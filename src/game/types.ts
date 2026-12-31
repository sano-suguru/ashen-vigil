// 遊びの状態の型。
export type Wound = 'cut' | 'pierce' | 'blunt' | 'fire' | 'holy' | 'taint';
export const WOUND_NAMES: Record<Wound, string> = { cut: '斬撃', pierce: '刺突', blunt: '打撃', fire: '火', holy: '聖', taint: '穢れ' };
export type Family = 'sword' | 'great' | 'spear' | 'mace' | 'bow' | 'rite';
export type Power = 'fire' | 'prayer' | 'taint';
export const FAMILY_NAMES: Record<Family | Power, string> = { sword: '剣と盾', great: '両手武器', spear: '槍', mace: '鈍器', bow: '弓', rite: '杖', fire: '火', prayer: '祈り', taint: '穢れ' };
export type SlotName = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'ring1' | 'ring2' | 'amulet';
export type ItemKind = 'weapon' | 'head' | 'body' | 'hands' | 'feet' | 'ring' | 'amulet';
export type Mat = 'wood' | 'stone' | 'iron' | 'dust';
export const MAT_NAMES: Record<Mat, string> = { wood: '木材', stone: '石材', iron: '鉄', dust: '残滓' };
export type Mats = Record<Mat, number>;

/** 放った時の装備。持ち替えるたびに能力計算が新しい表を作るので、矢・罠・エコーは古い表を共有できる。
 * 体力、構えや効果を再び使えるまでの時間は常にその場のものを見る。 */
export interface AttackKit {
  readonly stats: Stats;
  readonly statFlags: Record<string, number>;
  readonly family: Family;
  readonly weapon?: string;
  readonly weaponId?: number;
  readonly uniques: ReadonlySet<string>;
  readonly temper: '' | 'fire' | 'holy' | 'taint';
}

/** 一打の中身。 */
export interface Hit {
  kit?: AttackKit;
  /** 一本の杖を振って生じた全弾は、最初の結び目と焼いた相手を共有する。 */
  spool?: { start?: { x: number; y: number; id: number }; burnt: Set<number>; count: number };
  /** 投げ返しでは一振りに巻き込んだ相手を共有し、押し合う敵に何度も同じ傷を与えない。 */
  toss?: { kit: AttackKit; seen: Set<number> };
  /** 頭を外れた一打の接点。攻撃単位で写し、貫通した矢に残さない。 */
  impact?: { x:number; y:number; z:number };
  /** 継ぎ目に直接届いた相手。傷の表示だけを手前に寄せる遠隔効果とは分ける。 */
  joint?: number;
  /** 割り込みと巨人狩りは、巨体が荷を支えていても体勢をしっかり削る。 */
  unbalance?: number;
  /** ひと振りで生じる複数の刃、飛び道具、設置した罠が共有する。最初に当たった一撃だけが使う。 */
  firstHit?: { ember: boolean; blood: number };
  /** 十字撃ちで、その敵に最初に届いた方向。同じ方向から来る扇の中の複数の矢は通す。 */
  cross?: { side: number; struck: Map<number, number> };
  /** 放った武器の聖印。着弾するまでに持ち替えても、後から付いたり消えたりしない。 */
  hallow?: boolean;
  /** 放った時点で火炎の細工がある。地面の油に直接火を移せる。 */
  kindle?: boolean;
  /** 守り火は入力ごと。着弾の遅れた矢、複数の仲間、繰り返す鐘が同じ一回分を分け合う。 */
  supply?: { spent: boolean };
  /** 土地の罠。武具で発動・増幅しない。 */
  hazard?: boolean;
  /** 薬売りの煙幕。薬煙の回復とは別に、敵の飛び道具の進みを鈍らせる。 */
  screen?: boolean;
  /** 拠点の仕掛け。落石などと同じく、自分の武具の追撃は起こさない。 */
  facility?: BuildKind;
  /** 発射した位置と向き。射手や弩を移すと以前の戦績を引き継がない。 */
  station?: string;
  /** 落とした鉄球を中心に弾く場合も、見通しと盾の判定は攻撃者から行う。 */
  scatter?: { x: number; y: number };
  drive?: number;
  dmg: number;
  type: Wound;
  /** 押し戻す速さ。 */
  push?: number;
  /** 体勢を崩す力。 */
  poise?: number;
  /** 当たった時の止め（更新の数）。 */
  stop?: number;
  crit?: number;
  /** 地を踏む者にだけ当たる（杭の床）。 */
  ground?: boolean;
  /** 霊には当たらない（油火）。 */
  solid?: boolean;
  /** 体力の吸い取り（与えた傷に対する割合）。 */
  leech?: number;
  burn?: number;
  bleed?: number;
  rot?: number;
  oil?: number;
  slow?: number;
  root?: number;
  mark?: number;
  /** 流れる血を一度に弾けさせる（virtues.ts「屠殺人」）。 */
  reap?: { spills: { x: number; y: number; dmg: number }[]; seen: Set<number> };
  /** 通常攻撃（気力が戻る）。 */
  basic?: boolean;
  /** 矢が当たった瞬間の進行方向。壁で跳ねた後や、返ってきた矢にも使う。 */
  bowshot?: number;
  /** 一段ごとの判定。飛び道具が届く前に次の段へ移っても混同しない。 */
  step?: number;
  bypass?: boolean;
  pin?: boolean;
  /** 出した技。固有装備と能力の決まりが見る。 */
  skill?: string;
  /** 地に残る火や穢れが焼く傷。止め・のけぞり・血しぶきを起こさず、静かに減らす。 */
  quiet?: boolean;
  /** 罠・仲間・炎など、主人公が直に振った物でない一打。 */
  far?: boolean;
  onKill?: (g: import('./game').Game, f: Foe) => void;
  onHit?: (g: import('./game').Game, f: Foe, dmg: number) => void;
}

/** 主人公の動作。pose は描画の姿の名前。 */
export interface Act {
  kind: 'attack' | 'skill' | 'dodge' | 'stagger' | 'drink' | 'rise' | 'use' | 'regrip';
  /** 武器を手放した後、次の一打までの速さと、技へつなげるか。 */
  regrip?: { rate: number; swing: boolean };
  /** 地面の指定と区別し、直接放つ一射だけ敵の高さを使う。 */
  direct?: boolean | (() => boolean);
  t: number;
  /** 当たる（効く）時。 */
  hitAt: number;
  fired: boolean;
  /** ここを過ぎると移動・次の攻撃で中断できる。 */
  freeAt: number;
  dur: number;
  dir: number;
  pose: string;
  step: number;
  /** 踏み込みの速さと、続く時間。 */
  lunge: number;
  lungeT: number;
  /** 前へ盾を出してから、もう一度照準を追って刃を返す。 */
  retort?: boolean;
  /** 反撃の盾と剣で分け合う一手。 */
  supply?: Hit['supply'];
  /** 追撃で既に踏み込める距離を確かめた一歩。 */
  pursuit?: boolean;
  /** 切り倒しで、最初の弧を振り抜いた先まで腰を返す。 */
  felling?: boolean;
  /** 二突き目の後、石突きを引き抜き後ろに弾く。 */
  lever?: boolean;
  skill?: string;
  slot?: number;
  fire?: () => void;
  /** 動作の間ずっと呼ぶ（突進・回転など）。 */
  tick?: (dt: number, t: number) => void;
  /** 無敵の間。 */
  ghost?: number;
  /** 動作の間に歩ける速さの割合。 */
  walk?: number;
  armor?: boolean;
}

export type StatKey =
  | 'dmg' | 'cut' | 'pierce' | 'blunt' | 'fire' | 'holy' | 'taint' | 'melee' | 'shot' | 'far'
  | 'sword' | 'great' | 'spear' | 'mace' | 'bow' | 'rite' | 'prayer'
  | 'crit' | 'critDmg' | 'speed' | 'hp' | 'hpPct' | 'regen' | 'spirit' | 'spiritRegen' | 'spiritHit' | 'armor' | 'resist'
  | 'move' | 'leech' | 'cdr' | 'area' | 'dur' | 'ally' | 'thorns' | 'heal' | 'flask' | 'poise' | 'poiseDmg' | 'cost' | 'burn' | 'bleed' | 'rot' | 'dodge' | 'luck' | 'taken' | 'wpn';
export type Stats = Record<StatKey, number>;

export interface Item {
  id: number;
  kind: ItemKind;
  base: string;
  /** 0 並・1 良・2 逸・3 固有。 */
  rank: number;
  level: number;
  /** 造りと来歴は入手時に決まる。お気に入りを鍛えても別の品にはならない。 */
  make?: number;
  affixes: [StatKey, number][];
  unique?: string;
  /** 拾った個体に残る特殊効果。細工付きの並にだけ、鍛冶屋が打てる基本の細工を一つ足せる。 */
  virtues: string[];
  /** 数値を打ち替えた最初の枠。次もこの枠だけ打ち替えられる。 */
  reworked?: number;
  /** 宿した穢れ（taints.ts の名前）。 */
  taint?: string;
  /** 地金を鍛えたお気に入りを一括分解の候補から外す。 */
  tempered?: boolean;
  /** 数値の打ち替え・追加をした回数。 */
  forged?: number;
  seen?: boolean;
  lock?: boolean;
}

export interface SkillSlot { id: string }

export interface Hero {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 自分の足で動いている速さ（vx・vy は押された・踏み込んだ速さ）。 */
  wx: number;
  wy: number;
  /** 跳んでいる高さ。 */
  z: number;
  /** 体の向きと、狙い。 */
  heading: number;
  aim: number;
  r: number;
  hp: number;
  spirit: number;
  /** 護り（先に減る体力）。 */
  ward: number;
  wardT: number;
  act: Act | null;
  /** 先行入力。 */
  buffer: { kind: 'attack' | 'skill' | 'dodge' | 'flask'; slot: number; t: number } | null;
  /** 吸収した割合と、その分が戻り始める時刻。持ち替えで吸い直せないよう、装備には置かない。 */
  drained?: { tick: number; used: number };
  combo: number;
  comboT: number;
  /** 持ち直した一本だけ、同じ連撃を続けられる。次の行動を始めるまで。 */
  sequence?: { weapon: Item; combo: number; t: number; parting?: number };
  /** リカーブボウの二射目。連撃の途切れで消える。 */
  parting?: number;
  stop: number;
  ghost: number;
  dodgeCd: number;
  dodges: number;
  cds: Record<string, number>;
  flasks: number;
  buffs: Record<string, number>;
  statuses: { slow: number; burn: number; burnDps: number; rot: number; rotDps: number; root: number };
  moving: boolean;
  walk: number;
  hurtT: number;
  lastHitT: number;
  dead: number;
  wet: number;
}

export interface Foe {
  /** 歩く時と敵同士で押し合う時に、毎回名前から体格と移動法を引き直さずに済む。 */
  readonly def: import('./foes').FoeDef;
  readonly giant?: (typeof import('./giants').GIANTS)[string];
  /** 戦場で露出した継ぎ目を外された。骸にも残す。 */
  loosed?: boolean;
  spine?: import('./eel').Vertebra[];
  swim?: number;
  /** 香炉を放した場所。囚人が押されても錘は予告した線を通る。 */
  censer?: { x: number; y: number; heading: number };
  id: number;
  readonly kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  heading: number;
  hp: number;
  max: number;
  level: number;
  /** 0 並・1 強い・2 名のある・3 主。 */
  rank: number;
  traits: string[];
  /** 吸血の残り回数。起き直した時にも持ち越す。 */
  draughts?: number;
  /** 夜の頼まれ事の相手（hunts.ts）。 */
  hunt?: string;
  name?: string;
  boss?: string;
  /** 主が目を開けた時、見覚えのある品を身に着けていたか。 */
  recognized?: boolean;
  /** その構えの途中だけ、主人公が場にある物を斬ったり打ち返したりできる。 */
  unravel?: (s: import('./combat').Shape, hit: Hit) => void;
  phase: number;
  /** 技の進む速さ。鈍った・止まった分だけ、予兆も一緒に遅らせる（予兆が消えた後に当たるのを防ぐ）。 */
  pace: number;
  state: 'sleep' | 'chase' | 'act' | 'stagger' | 'rise' | 'dead';
  /** 姿と、その進み（描画が読む）。 */
  pose: string;
  poseT: number;
  poseDur: number;
  /** 姿の中で、当たる時。 */
  poseHit: number;
  script: Generator<number, void, void> | null;
  /** 主が次に見せる構え。技を選んだだけで、まだ動き出していない間に限る。 */
  preparing?: string;
  wait: number;
  stateT: number;
  poise: number;
  poiseMax: number;
  stop: number;
  hitT: number;
  hitDir: number;
  deadT: number;
  /** 壁への激突はぶつかった時に解決する。施設の太矢は射手の番号を持ち、装備では強くならない。 */
  wallHit?: { dmg: number; pin: boolean; kit?: AttackKit; station?: string };
  thrown?: Hit['toss'];
  /** 技ごとの再使用待ち。装備・施設などから受けた効果と同名でも干渉しない。 */
  delays: import('./foe-ai').MoveDelays;
  cds: Record<string, number>;
  think: number;
  /** 前に追う相手を決めた所。壁際で進めずにいるかを測る。 */
  tx: number;
  ty: number;
  moving: boolean;
  walk: number;
  speed: number;
  burn: number; burnT: number; burnKit?: AttackKit;
  bleed: number; bleedT: number; bleedKit?: AttackKit;
  rot: number; rotT: number; rotKit?: AttackKit;
  oil: number; slow: number; root: number; mark: number;
  guard: number;
  pack: number;
  homeX: number;
  homeY: number;
  /** 大群の一員（本拠地の灯を目指す）。 */
  horde?: boolean;
  /** 壁を壊している・飛んでいる・見えないなど、種類ごとの値。 */
  k: number;
  z: number;
  hidden: boolean;
  dmgK: number;
  moveDir: number;
  scale: number;
  tint: number;
  /** 屍者が地上に出た場所。沼を離れたり倒れたりしても、水を吸った服はそのまま残る。 */
  burial?: number;
  immune: number;
  leash: number;
  /** 追跡範囲の外で巻き込まれた事故。主人公と刃を交えるまでは離脱の回復を付けない。 */
  accident?: boolean;
  /** 番人がいま名を削っている石と、刻み終えた画数。 */
  carving?: { x: number; y: number; count: number };
  /** 主の間の外に、主人公が居続けた秒数。 */
  away: number;
  /** 主が、自分の間の真ん中から離れている長さ。 */
  out?: number;
  /** 長い壁の外側に回った主が帰る道。 */
  homeward?: import('./return-path').ReturnPath;
  /** 人間の道には出られなかった巨体の、川や石壁を迂回する道。 */
  crossing?: import('./return-path').Crossing;
  noLoot?: boolean;
  /** 狙っている相手（主人公・仲間・置いた物・灯）。 */
  tgt: { x: number; y: number; r: number } | null;
  /** 同じ拍に仲間が道を引き直した。次の一歩で角を見直す。 */
  checkTurn?: boolean;
  reroute: number;
  /** 近接の目印、迎撃施設が狙っている間、押した敵を罠へ送れる間。 */
  spotted: number;
  inSight: number;
  driven: number;
  /** 体の幅に合わせて引き直した、次の角までの短い道。 */
  detour?: { x: number; y: number; left: number; stamp: number; steps: { x: number; y: number }[] };
  /** 戦いになるまで歩く持ち場。狙って攻撃する対象ではない。 */
  post?: { x: number; y: number; heading: number };
  /** 一団の合図を待つ。自分に危害を受ければすぐ動く。 */
  waiting?: boolean;
  /** 縫い合わされた軍旗を裂くまで同じ穴にいる二軍。命令の間だけ互いの矢が当たる。 */
  regiment?: 'post' | 'column';
  bait?: { x: number; y: number; r: number; trail?: number };
}

/** 骸。描画と、骸を使う技が読む。 */
export interface Body { loosed?: boolean; burial?: number; hunt?: string; spine?: Foe['spine']; id: number; raised?: boolean; kind: string; x: number; y: number; t: number; rank: number; used: boolean; heading: number; dir: number; scale: number; tint: number }
/** まわりを巡る灯。 */
export interface Orbit {
  watch?: { ready: boolean; target?: { x: number; y: number } };
  /** 両脇の灯は回転せず、狙いに遅れて体の両側を押さえる。 */
  satellite?: boolean;
  heading?: number;
  t: number; life: number; n: number; r: number; hit: Hit; seen: Map<number, number>; look: string;
  still: { x: number; y: number } | null;
  /** 灯ごとの、あと何度焼けるか。0 で消える。 */
  fuel: number[];
}
export interface Trap { hub?: Trap; id: number; x: number; y: number; r: number; t: number; life: number; look: string; fire: (target: Foe) => void }
export interface Keg { loose?: boolean; roll?: { a: number; d: number }; id: number; x: number; y: number; t: number; fire: (x: number, y: number) => void }

export interface Shot {
  /** 飛んでいる姿の高低差。見張り台の射線や地上の当たり判定とは独立。 */
  rise?: { lift: number; peak: number; fall: number };
  id: number;
  team: 'hero' | 'foe';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  r: number;
  hit: Hit;
  t: number;
  life: number;
  pierce: number;
  chain: number;
  ret: boolean;
  back: boolean;
  look: string;
  home: number;
  quarry?: number;
  /** 鴉が降りる一体。飛び立つ間は -1。上を飛び越えた敵や壺には触れない。 */
  swoop?: number;
  /** 曲がる前の射線にいた一体を優先。巨体の狙った部位へは直進する。 */
  guided?: { id: number; part: boolean };
  /** ホーミングの矢が前方で次の標的を探し始める弾齢。壁で反射するたびに更新。 */
  seekAt?: number;
  /** 地面に残せる投げ槍。手を離れた時から数え、着地するとこの秒数だけ残る。 */
  plant?: number;
  seen: Set<number>;
  /** 坑道の反響は、一発の弾につき一度しか返らない。 */
  rang?: boolean;
  /** 弦を結ぶのは行き止まり。ブーメランで帰る前に外す。 */
  hitch?: (x: number, y: number) => void;
  onEnd?: (g: import('./game').Game, s: Shot) => void;
  onTick?: (g: import('./game').Game, s: Shot, dt: number) => void;
  through?: boolean;
  from?: number;
  /** 大群の射手。着弾前に倒れても、矢は灯と施設に届く。 */
  raider?: Foe;
  approach?: import('./approach').Footfall[];
  nock?: { x: number; y: number };
  /** 発射時に決まる挙動。破片は親の効果を継がない。 */
  banks?: number;
  /** 最後に返った面。空文字は岩や仮の壁。チェインで曲がったら解除する。 */
  bankPost?: string;
  /** 連ね矢の一射で既に射抜いた相手。別の敵に当たる威力は落とさない。 */
  volley?: Set<number>;
  split?: boolean;
  /** 設置やエコーも、一回の技を起点とする破片は同じ場所で増やさない。 */
  splitSpots?: Set<number>;
  splitScale?: number;
  drill?: boolean;
  /** 今の射線上で一体を貫いた。反射やチェインの先は別の列として数える。 */
  drilled?: boolean;
  /** チェインで実際に飛び移った回数。折り返し時に残り回数を捨てても威力を引き継ぐ。 */
  hops?: number;
  returning?: boolean;
  /** 放物線で飛ぶ物の、落ちる所。 */
  arc?: { x0: number; y0: number; x1: number; y1: number; h: number };
}

export interface Patch {
  from?: number;
  id: number;
  kind: 'fire' | 'oil' | 'holy' | 'rot' | 'smoke' | 'blood' | 'bell' | 'ghost' | 'caltrops' | 'coffer';
  team: 'hero' | 'foe';
  x: number;
  y: number;
  r: number;
  t: number;
  life: number;
  hit: Hit;
  every: number;
  tick: number;
  follow?: boolean;
  chime?: import('./chimes').Chime;
  /** 大地裂きの畝。油に火が入った後にも方向が残る。 */
  furrow?: number;
  /** 脱いだ上着。元からある火や沼と別に、踏んだ敵を一度だけ汚す。 */
  molt?: { dir:number; seen:Set<number> };
  /** 沼の心臓。回避するまで足元からの距離を保つ。 */
  tide?: { dx: number; dy: number; a?: number; placed: boolean; travel: number };
}

/** 敵の攻撃の予兆。地面に描く。 */
/** 地に現れる兆しの種類。どれも、これから起きることの前ぶれの絵になる。 */
export type Omen = 'crack' | 'shadow' | 'blood' | 'ember' | 'holy' | 'rot' | 'water' | 'track' | 'star' | 'root' | 'chain' | 'rope' | 'bone' | 'noose' | 'safe';
export interface Transit {
  cx: number; cy: number; axis: number;
  tick: number; steps: number; next: number;
}
export interface Tell {
  /** 攻撃や移動で触れる実物。予兆と同じ時刻で動かし、中断で片付ける。 */
  watching?: { x:number; y:number; ratio:number };
  sign?: 'knot' | 'bar' | 'price' | 'wheel' | 'rest' | 'fare' | 'silk' | 'flask' | 'plank' | 'cage' | 'feather' | 'lantern' | 'seal';
  /** 防衛中に灯をかすめる迷い火。術者と同じ予兆を参照し、踏んだ一点だけ消せる。 */
  snuff?: 'primed' | 'cut' | 'spent';
  /** 手を離れた波も、主との戦いを終えた時には予兆と着弾を一緒に取り下げる。 */
  from?: number;
  /** 構えている手ごと押せる技。相手を追わず、構えた向きは保つ。 */
  grip?: { x: number; y: number };
  /** 構えの間に立てた壁も、握った刃と同じ所で地面の予告を遮る。 */
  reaches?: (x: number, y: number) => boolean;
  /** 波の途中で試練が途切れたら、予兆と打撃を同時に止める。 */
  active?: () => boolean;
  id: number;
  foe: number;
  shape: 'arc' | 'circle' | 'line' | 'ring';
  x: number;
  y: number;
  dir: number;
  r: number;
  /** 弧の広さ・線の幅・輪の内側の半径。 */
  w: number;
  t: number;
  dur: number;
  /** 影の予兆で、落ちてくる物の形（なければ石や鉄の塊）。 */
  cast?: 'man' | 'beast' | 'bird' | 'rock' | 'sword' | /** 地に寝た剣。落ちずに、手元へ引き戻される。 */ 'lain';
  /** 出した敵の種類。体から離れて残る兆し（foe が 0）も、その敵だけの絵で描く。 */
  by?: string;
  /** 薙ぐ光が、最初の筋からどちらへどれだけ回るか（ラジアン）。 */
  spin?: number;
  /** 放つ前に体の脇で育つ飛び道具。look と type は飛ぶ時と同じ絵、r は体の太さ。 */
  brew?: { look: string; type: Wound; r: number; big: boolean; mouth?: number };
  /** 打ち始めてからも危ない間（突進が走り抜けるまで）。印を残す。 */
  stay?: number;
  /** 牢番の開く戸。最後の格子の鍵と区別する。 */
  sill?: true;
  /** 渡し綱。水路を示す線の出発点に、横向きの綱がある。 */
  tow?: 'out' | 'back' | 'slack';
  /** 水桶で流せる蝋と油、火がついたら途中で消せない火薬。 */
  fuel?: 'wax' | 'jar' | 'powder';
  /** むき出しになった灯から目をそらす。中心は頭上の灯か、灯台の上。 */
  glare?: 'stand' | 'crown';
  /** 星見の二つの輪。交点と軸は動かず、当たる星だけがその上を進む。 */
  transit?: Transit;
  /** 星読みが空を測る糸。滑った跡に張り詰める。 */
  cord?: true;
  safe?: boolean;
  /** 大技の兆し。ない物はふつうの一打で、構え・刃の光・音で読ませる（設計書「戦い」）。 */
  omen?: Omen;
}

export interface Ally {
  role?: 'twin' | 'beacon' | 'double' | 'king' | 'heir' | 'wing';
  quarry?: Foe;
  order?: Foe;
  windup?: number;
  id: number;
  kind: string;
  x: number;
  y: number;
  heading: number;
  hp: number;
  max: number;
  t: number;
  life: number;
  hit: Hit;
  cd: number;
  pose: string;
  poseT: number;
  poseDur: number;
  moving: boolean;
  walk: number;
  speed: number;
  reach: number;
  r: number;
  killer?: number;
  name?: string;
  look?: number;
  homeX?: number;
  homeY?: number;
}

export type BuildKind = 'palisade' | 'wall' | 'gate' | 'spikes' | 'firepot' | 'ballista' | 'holylamp' | 'brazier' | 'smithy' | 'herbs' | 'tower' | 'grave';
export interface Structure {
  id: number;
  kind: BuildKind;
  x: number;
  y: number;
  r: number;
  rot: number;
  hp: number;
  max: number;
  cd: number;
  hitT: number;
  level: number;
  /** 巻き上げ・引き絞り中の狙い。区画の出入りで持ち越さない。 */
  aim?: { id: number; dir: number; t: number };
  heading?: number;
  echo?: number;
}

export interface Drop {
  /** 農地の初めの一品。遠くで倒したときも足元へ来る。 */
  first?: boolean;
  id: number;
  x: number;
  y: number;
  t: number;
  item?: Item;
  mat?: Mat;
  n: number;
  /** 体力・薬の玉。 */
  orb?: 'hp' | 'flask';
  key?: string;
}

/** 描画と音への合図（遊びの結果には効かない）。 */
export interface Fx {
  k: string;
  /** レベル・防衛で能力を得た時の累計。上限で増えない時は 0。 */
  talent?: number;
  x: number;
  y: number;
  z?: number;
  a?: number;
  r?: number;
  n?: number;
  type?: Wound | string;
  text?: string;
  id?: number;
  /** 専用の絵の名（render/strikes.ts）。ない時は合図の種類から選ぶ。音は k で決める。 */
  art?: string;
}

export interface Sight { x: number; y: number; z: number; r: number }
export interface Intent {
  /** 画面に描かれた体か継ぎ目を指した時だけ。地面の狙いも残す。 */
  sight?: Sight;
  mx: number;
  my: number;
  /** 狙う所（区画の座標）。 */
  ax: number;
  ay: number;
  attack: boolean;
  skills: number;
  dodge: boolean;
  flask: boolean;
  use: boolean;
}
export const NO_INTENT: Intent = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, skills: 0, dodge: false, flask: false, use: false };
