// ゲーム状態の型。保存される状態はすべてここにある型で表す。
import type { Job, ResidentLook, UndeadKind, AnimalKind, UndeadVariant } from '../art/kinds';
import type { SpecialId, RelicId } from '../world/specials';
import type { SettlementKind } from '../world/names';
import type { MiasmaSource } from '../world/source';
import type { Enclosure } from '../world/execution';

export type Resource = 'food' | 'wood' | 'stone' | 'iron' | 'herb';
export type Stock = Record<Resource, number>;

export type BuildingType =
  | 'chapel' | 'handcart' | 'house' | 'storehouse' | 'well' | 'farm'
  | 'burnthouse' | 'wreckcart' | 'wallstub' | 'deadstock'
  | 'palisade' | 'palisade_gate' | 'stonewall' | 'stonewall_gate'
  | 'watchtower' | 'brazier' | 'noticeboard' | 'smithy' | 'graveplot' | 'ashstele' | 'fencestep' | 'hedge'
  | 'cathedral' | 'citywall' | 'walltower' | 'citygate' | 'townhouse' | 'markethall' | 'fountain' | 'stall'
  | 'sanctumwall' | 'oratory' | 'belltower' | 'saint' | 'ossuary' | 'cryptgate' | 'tomb' | 'barricade' | 'gibbet' | 'grandstair' | 'colossus' | 'colonnade' | 'wayshrine' | 'pyre';

export interface Building {
  id: number;
  /** どの集落の建物か（集落 ID）。 */
  sid: number;
  type: BuildingType;
  x: number;
  y: number;
  /** 回転（壁のみ）。ラジアン。 */
  rot: number;
  /** 足場の幅と奥行き（回転前）。 */
  w: number;
  d: number;
  variant: number;
  /** 家々の間に足した篝火（死霊に人を奪われた集落が足す。設計書 §36）。 */
  amongHouses?: boolean;
  /** 今夜、篝火に火が入っていない（日暮れに一晩分の薪をくべて決める。木材が足りない夜は灯らない。篝火が燃えるのは、夕暮れに暗くなり始めてから夜明けに明るくなるまで。§6）。 */
  unlit?: boolean;
  hp: number;
  maxHp: number;
  /** 0..1。1 で完成。 */
  progress: number;
  /** 資材を運び込み済みか。 */
  supplied: boolean;
  /** 壊れて使えない（大工が直すまで）。 */
  broken: boolean;
  /** 門が開いているか（門のみ。夜明けに開き、日暮れに閉まる。主人公も開け閉めできる。§31）。 */
  open?: boolean;
  /** 夜に主人公が開けた門（離れれば見張りが閉める。夜明けに消す。§45）。保存する（読み込み直しても閉める）。 */
  heroOpen?: boolean;
  /** 柵の輪の何番目か（壁のみ）。 */
  ring?: number;
  /** 柵・石壁がどの段の輪の物か。 */
  ringLv?: number;
  /** 畑の育ち具合 0..1。 */
  growth?: number;
  /** 夜に屍者に踏み荒らされた日（柵の外の畑。次の日の終わりまで足跡が残る。設計書 §41）。 */
  trampledDay?: number;
  /** 新しい柵の線にかかる畑。次の刈り入れを済ませたら取り払う（設計書 §6）。 */
  evict?: boolean;
  /** 中にいる住民。 */
  occupants: number[];
  /** 家に住む人がいなくなってからの夜明けの数（空き家が傷んで見える。growth.ts）。 */
  emptyDays?: number;
  /** 鍛冶場の段階（1..3）。 */
  tier?: number;
  /** 増築中（鍛冶場）。to は増築後の段階。 */
  upgrade?: { to: number; progress: number; supplied: boolean };
  /** 段が上がった日（鍛冶場。これまでの早送りで、その年の段で描く。past.ts）。 */
  tierDays?: number[];
  doorX: number;
  doorY: number;
  /** 破られて建て直した壁（継ぎはぎが残る。§32）。 */
  patched?: boolean;
  /** 落ちた町の跡に残る、片付けると出る木と石（設計書 §55）。 */
  left?: Partial<Stock>;
  /** 冬の付け柵（水が凍る間だけ、柵を立てない水の側に立てる軽い柵。解けたら取り払う。設計書 §55）。 */
  winter?: boolean;
  /** 夜に破られた所を、住民が急ごしらえで塞いだ壁（荷車・薪・戸板の山。昼に直し切るまで。§36）。 */
  plug?: boolean;
  /** 踏み台：前にある柵（建物 ID）。柵が破れたり塞がれたりしている間は、上から柵越しに戦えない（§36）。 */
  fence?: number;
  /** 垣：めぐらせた家（建物 ID）。家が無くなれば片づける（§55）。 */
  house?: number;
  /** 柵：外から叩かれた・破られた夜の数（大工が踏み台を作る所を選ぶ。§36）。 */
  struckNights?: number;
  /** 初めて継ぎはぎが残った日（これまでの早送りで、その年より前は継ぎはぎなしで描く。past.ts）。 */
  patchedDay?: number;
  /** 墓地に眠る人（住民 ID）。設計書 §19。 */
  graves?: number[];
  /** 灰の碑に名を刻まれた人（住民 ID）。 */
  names?: number[];
  /** 戸が内から破られた日（人狼が家の中で獣になって出ていった。設計書 §28）。 */
  clawedDay?: number;
  /** 建ち上がった日（世界が始まってから建った物だけ。これまでの早送りで、昔の集落の姿を見せる。past.ts）。 */
  builtDay?: number;
  /** 取り払われた日（Game.gone に残した、昔の景色のためのコピーだけ）。 */
  goneDay?: number;
}

export type ResidentState =
  | 'idle' | 'walk' | 'work' | 'sleep' | 'inside' | 'flee' | 'fight' | 'eat' | 'leaving';

export interface LifeNote {
  day: number;
  text: string;
  /** その時の年齢（第6段階から。始まる前の歴史の出来事は年齢だけで示す）。 */
  age?: number;
}

/** 倒れ伏している間の記録（§45）。t は血を流し尽くすまでの秒、raise は起こす手当ての進み（0..1）、who は起こしに来ている者（主人公は -2）。 */
export interface Down {
  t: number;
  by: string;
  /** 主に倒された時、その主の場所の ID。 */
  lordSite?: number;
  raise: number;
  who?: number;
  /** そばに立っている味方がいる（屍者は立っている者を先に狙う）。毎フレーム downed.ts が求める。 */
  safe?: boolean;
  /** 倒れてからの秒（もがく姿と、倒れた主人公の鼓動の間合い）。 */
  since: number;
  /** 血の溜まっている所と、そこに留まっている秒、溜まり始めた時の体の向き（這う・引きずられると、その所に血だまりを残して足元から溜まり直す）。 */
  pool: { x: number; y: number; t: number; lie: number };
  /** 弱く呼ぶまでの秒。 */
  cryT?: number;
  /** 起こしに来ている住民が、まだこちらへ向かっている間の残り秒（向かうのをやめたら印を外す）。 */
  claimT?: number;
  /** 起こしに来た住民が、そばで傷を縛っている間の残り秒（その間だけ、主人公はつかめず、倒れた主人公は這わない）。 */
  tendT?: number;
}

export interface Resident {
  id: number;
  /** 聖都の住民の役目（設計書 §56）。聖都の外の住民は持たない。姿は job で描く。 */
  role?: import('./holy').HolyRole;
  /** 門前に身を寄せた日（聖都に着いた流れ者。家を得て町の人になれば消える。§56）。 */
  newDay?: number;
  /** 住んでいる集落 ID。旅の途中でどこにも属さない流れ者は -1。 */
  sid: number;
  /** 旅（開拓・移り住み・流れ者）。 */
  trip?: Trip | null;
  name: string;
  /** 家の名（「粉挽き」「葦沼」「ハルデ」。親から子へ受け継ぐ。設計書 §32）。 */
  house: string;
  sex: 'm' | 'f';
  /** 年齢（歳）。年が変わるたび（一年はひとつの季節。§27）に 1 増える。 */
  age: number;
  job: Job;
  look: ResidentLook;
  x: number;
  y: number;
  /** 動きの向き（ワールドの角度）。スプライトスタッキングのモデルを 16 方向で描く向き。 */
  heading: number;
  moving: boolean;
  anim: number;
  hp: number;
  satiety: number;
  energy: number;
  homeId: number | null;
  spouseId: number | null;
  /** 打って出て柵の外で斃れた家族のことで、翌朝から主人公に話しかけられた時に最初に言う言葉（§45）。day は斃れた日。 */
  sortieWord?: { text: string; day: number; /** 先に立った者の名 */ lead: string; /** 先に立ったのが主人公なら、その時の主人公（言う時に、今の主人公と同じなら「あんた」） */ rid?: number };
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
  cooldown: number;
  attackT: number;
  /** 地面での連撃の、今振っている（振った）段と、次の段につなげられる時（nowOf の時。§44） */
  combo?: number;
  comboUntil?: number;
  /** スタミナ（主人公と同じ決まり。arms.ts）と、戻り始めるまでの秒。満ちていれば持たない。 */
  stamina?: number;
  staminaDelay?: number;
  /** 跳び退いている間（回避。主人公と同じ決まり。arms.ts の DODGE）。 */
  dodge?: import('./arms').Dodge;
  /** 一突きを当てた・矢を放った・石を落としてからの秒数（振り抜く姿を描くため。motion.ts）。 */
  strikeT?: number;
  hurtT: number;
  /** 体力が尽きて倒れ伏している（§45）。起こされなければ血を流し尽くして死ぬ。 */
  down?: Down;
  /** 倒れるたびに減った最大体力（夜明けに戻る。§45）。 */
  cut?: number;
  sayText: string | null;
  sayT: number;
  thinkT: number;
  lastAte: number;
  /** 経路のキャッシュ。 */
  pathFor?: string;
  pathFail?: number;
  /** 狩りで、回り道をしないと届かなかった獲物（その日のうちは狙わない。夜明けに消す。residents.ts の HUNT_PATH）。 */
  huntGaveUp?: number[];
  /** 感染した日（設計書 §19）。治れば消える。 */
  infectedDay?: number;
  /** 薬草なしで感染を診てもらった日（一度の感染につき一度だけ、死を一日遅らせる）。 */
  treatedDay?: number;
  /** 亡骸の行く末（墓碑に刻む）。 */
  rest?: RestKind;
  restDay?: number;
  /** 弔われた（または起き上がった）集落。 */
  restSid?: number;
  /** 前の世界から来た人物の記録（設計書 §19）。 */
  legacy?: PersonRecord;
  /** 司祭が最後に清めに出向いた日（§20）。 */
  cleanseDay?: number;
  // ---- 第6段階（設計書 §26） ----
  /** 誓いを立てた時に授かった聖堂の剣と鎧の、前の段（誓いを解く時に戻す。§29）。 */
  oathGear?: { sword?: number; armor?: number };
  /** 誓いを破って信頼を失っている日（この日まで。§29）。 */
  distrustUntil?: number;
  /** 技 0..100。 */
  skills?: Partial<Record<SkillId, number>>;
  /** 生まれ（主人公として生まれた・選ばれた時）。 */
  birth?: BirthKind;
  /** 初めての出来事（もう記録した物）。 */
  firsts?: string[];
  /** 何を大事にするか（生まれの問いの答えで決まる）。 */
  values?: Partial<Record<ValueId, number>>;
  /** 生まれの問いの答え（年齢と、選んだ言葉。§26 K）。 */
  answers?: { age: number; q: string; a: string }[];
  /** 「いちばん古い記憶は？」の答えで伸びやすくなった技（§26 K）。 */
  aptPlus?: SkillId;
  /** 「何のために生きる？」の答え（答えたら決まる。§26 K）。 */
  purpose?: ValueId;
  /** 縁のある一人（住民 ID。「何のために生きる？」の答えで決まる。§26 K）。 */
  bondId?: number;
  /** 周りから怖がられている（感染者の子。この日まで）。 */
  stigmaUntil?: number;
  /** 老いが来て、髪が一夜で白くなった日（設計書 §33 の 18）。この季節が最期の季節。 */
  greyDay?: number;
  /** 老いが来る年（乱数で決めた年より上に置き直した時だけ。生まれの乱数で、もう老いの頃を越えた年を引いた主人公）。 */
  oldAge?: number;
  /** 最期の日（老いが来た季節のうちのどこか）。この日の夕暮れに息を引き取る。 */
  endDay?: number;
  /** 感染して、集落の外へ出された日（§26 K）。 */
  exiled?: number;
  /** 感染を匿われている（§26 K）。 */
  hidden?: boolean;
  /** 一生の印（珍しい経歴を拾うための数え）。 */
  deedsOf?: Partial<Record<string, number>>;
  /** 生まれた日（世界の日。始まる前の歴史で生まれた人は 0 以下）。 */
  bornDay?: number;
  /** 修道の誓いを立てた（結ばれない。§26 K）。 */
  vow?: boolean;
  /** 祖の騎士の名（名のある騎士の末裔）。 */
  lineage?: string;
  /** 身に着けた物（主人公として使った武具。乗り移る時に体へ移す）。 */
  kit?: Kit;
  /** 務めの初期装備から着替えた人と、弔いを待つ死者の持ち物（§61）。 */
  outfit?: import('./equipment').Outfit;
  // ---- 人狼（設計書 §28） ----
  /** 人狼の呪いを受けた日。治れば消える。屍者の感染と違い、手帳には出さない。 */
  curseDay?: number;
  /** 初めて獣になった日（これより後は、もう治らない）。 */
  turnedDay?: number;
  /** 最後に獣になった夜（その日）。一晩に一度だけ変わる。 */
  beastDay?: number;
  /** 獣の姿で外にいる（その獣のアンデッド ID）。その間、人の体はどこにもいない（inside は PROWLING）。 */
  beast?: number;
  /** 夜明けに人へ戻り、その場に倒れて眠っている残りの秒。 */
  slumberT?: number;
  /** 獣になった夜の翌朝、泥と血に汚れて戻った日。 */
  muddyDay?: number;
  /** 人狼だと知られた日（夜明けに倒れて眠っている所を見られた・祓い手に見抜かれた・獣の姿で討たれた）。 */
  exposedDay?: number;
  /** 人狼と疑われて、集落を追い出された日（濡れ衣のこともある）と、追い出した集落（どれにも、もう迎えられない）。 */
  banishedDay?: number;
  banishedFrom?: number[];
}

/** 身に着けた物（人ごとに持つ）。 */
export interface Kit {
  gear: Gear;
  relics: RelicId[];
  equip: { sword: RelicId | null; armor: RelicId | null; shield: RelicId | null };
}

/** 技（設計書 §26 E）。 */
export type SkillId = 'farm' | 'gather' | 'hunt' | 'build' | 'smith' | 'heal' | 'rite' | 'fight' | 'carry';
/** 何を大事にするか（節目の問いの答え。§26 K）。 */
export type ValueId = 'family' | 'faith' | 'duty' | 'wander';
/** 生まれ（設計書 §26 A）。 */
export type BirthKind = 'farmer' | 'hunter' | 'gatherer' | 'carpenter' | 'priest' | 'apprentice' | 'pioneer' | 'orphan' | 'infected' | 'foundling' | 'scion' | 'legacy';

/** 亡骸の行く末：埋葬・火葬・起き上がって討たれた・起き上がって崩れた（朝日・数字の夜）。 */
export type RestKind = 'buried' | 'burned' | 'slain' | 'risen';

/** 地面に横たわる亡骸。弔わなければ翌晩起き上がる（設計書 §19）。 */
export interface Corpse {
  id: number;
  /** 住民 ID（行方知れずの騎士の亡骸は -1）。 */
  rid: number;
  x: number;
  y: number;
  /** どの集落の死者として弔われるか（旅の途中なら -1）。 */
  sid: number;
  /** この日の夕暮れに起き上がる。 */
  riseDay: number;
  /** 感染で死んだ（必ず火葬）。 */
  infected?: boolean;
  /** 運んでいる住民 ID（主人公が運んでいれば BODY_CARRIER。funeral.ts）。 */
  carrier?: number;
  /** 墓守が見守って、起き上がりを一晩遅らせた（一人一度。§26 G）。 */
  kept?: boolean;
  /** 弔いの場（墓地・火葬の場）まで運ばれた。 */
  staged?: boolean;
  /** 弔いの進み具合（秒）。 */
  work?: number;
  /** 行方知れずの騎士の亡骸。 */
  knight?: boolean;
  /** 集落の騎士の亡骸が着けていた剣と鎧の段（倒れた時のまま描く。主人公の騎士は、続けた後も前の体の物で）。 */
  gear?: { sword: number; armor: number };
  /** 主人公が運んできた（住民の言葉に出る）。 */
  byBody?: boolean;
  /** 骨（起き上がらない。弔うと、元の場所の穢れが減る。§20）。 */
  bones?: boolean;
  /** 野ざらしの秒（屍喰い鴉が降りてくるまで。設計書 §28）と、ついばまれた秒（鴉一羽につき）。rotted はついばまれて傷んだ。 */
  bareT?: number;
  peckT?: number;
  rotted?: boolean;
  /** 骨の元の場所。 */
  site?: number;
  /** 名もない骨の町。 */
  town?: number;
}

/** 遊んでいる間に起きたこと（住民の言葉と流れ者の身の上の元。設計書 §15 の 5・§19）。 */
export interface Deed {
  kind: 'buried' | 'risen' | 'slain' | 'defiled' | 'purified' | 'fell' | 'missing' | 'altar' | 'pyre' | 'bones' | 'cleanse';
  day: number;
  rid?: number;
  sid?: number;
  site?: number;
  /** した人（NPC の騎士・司祭の名。主人公なら無し）。 */
  by?: string;
  /** した人の住民 ID（その人が自分のことを人ごとのように語らないため）。 */
  byRid?: number;
  /** 主を討ったのが騎士でなく、見張りを率いた見張りだった。 */
  byWatch?: true;
  /** 主を討った騎士の脇に主人公がいた（斬り合いに加わった。噂で「一人で」と言わない）。 */
  withHero?: true;
  /** 主人公がした事なら、その時の主人公（住民の言葉で呼び方を分ける。§31）。 */
  hero?: DeedHero;
}

/** 記録に残す、その時の主人公（§31）。 */
export interface DeedHero {
  rid: number;
  name: string;
  /** その時、誓いを立てた騎士だったか。 */
  knight: boolean;
}

/** 骨（起き上がって討たれた者・陥落した集落の弔われなかった者）。調べると名前が分かる。 */
export interface Remains {
  id: number;
  /** 住民 ID（名もない骨は -1）。 */
  rid: number;
  x: number;
  y: number;
  /** どの場所の骨か（弔うとその場所の穢れが減る。§20）。 */
  site?: number;
  /** 名もない骨の、生まれた町（歴史の町 ID）。 */
  town?: number;
  /** 飢えの町の跡で力尽きた骸（場面の飾りだった骸を弔えるようにした物）。描く向き（rot）と、元の場面の物の番号（scene）を持つ。 */
  starved?: { rot: number; scene: number };
  /**
   * 処刑場の丘の刑場の杭に晒した首（設計書 §51）。rot は首の向く向き（刑場の内）。杭の上にある間は首切り役人の目になり、
   * 下ろすと（消すと）杭の根もとのふつうの骨になる。
   */
  head?: { rot: number };
}

/** 焦げた地面・穢れの染み・草の戻る跡（設計書 §19）。 */
export interface Scorch {
  x: number;
  y: number;
  r: number;
  /** 経った日（雨の日は二日分）。REGROW_DAYS で草が戻りきる。 */
  age: number;
  /** 陥落した集落の荒れた跡が、浄化で緑に戻っていく所。 */
  regrow?: boolean;
}

/** 世界の外へ持ち出せる、人物の記録（設計書 §8・§19）。第9段階でサーバーへ送る形式。 */
export interface PersonRecord {
  format: 'lychgate/person';
  v: 2;
  name: string;
  /** 家の名（§32）。 */
  house: string;
  sex: 'm' | 'f';
  age: number;
  job: Job;
  look: { hair: number; skin: number; cloth: number };
  /** どの世界の、どの集落の人か。 */
  world: { seed: number; trait: string; settlement: string; day: number };
  /** 主な出来事（3 つまで）。 */
  events: string[];
  /** 亡くなっていれば、その日と理由。 */
  death?: { day: number; cause: string };
  /** 中身のチェック（書き換えを見分ける）。 */
  check: string;
}

export type TripKind = 'pioneer' | 'migrant' | 'wanderer' | 'peddler';

/** 集落の外を歩いて旅をしている。 */
export interface Trip {
  kind: TripKind;
  /** 出てきた集落（流れ者は -1）。 */
  from: number;
  /** 行き先の集落（開拓は -1、行き先を決めていない流れ者も -1）。 */
  to: number;
  /** 行き先の地点。 */
  tx: number;
  ty: number;
  /** 開拓の行き先が浄化した廃村なら、その場所 ID。 */
  siteId?: number;
  /** 主人公の後をついて歩いている（道中を守ってもらう）。 */
  follow?: boolean;
  /** 夜をしのいでいる集落。 */
  shelter?: number;
  /** 夜に聖堂へ逃げている途中（逃げ始めたら、主人公から離れても聖堂まで逃げ切る）。 */
  flee?: boolean;
  /** 経路をたどった位置（経路の何番目か）。 */
  step?: number;
  /** 旅立った日。 */
  day: number;
  /** 行商人：荷を届けて、家へ戻る途中（§26 G）。 */
  back?: boolean;
  /** 開拓：道中で倒れた仲間の名（着いた地に、その名を付ける。§32）。 */
  mourn?: string;
  /** 行商人と連れ立って歩く（道中の夜に襲われにくい）。 */
  guarded?: boolean;
  /** 川を渡れずに足止めされた日（水が引くか凍るのを待っている）。 */
  stuck?: number;
  /** 誰もいない世界の流れ者が向かう・身を寄せている廃村（落ちた集落の ID。§30）。 */
  ruin?: number;
  /** 廃村に着いて、そこで待っている。 */
  camp?: boolean;
}

export type TaskKind = 'chop' | 'mine' | 'farm' | 'build' | 'hunt' | 'heal' | 'guard' | 'wander' | 'home' | 'eat' | 'flee' | 'pray' | 'sleep' | 'forge' | 'salvage' | 'haul' | 'rite' | 'cleanse' | 'fletch' | 'market' | 'clear';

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
  /** 数え（清めで弔った骨の数など）。 */
  n?: number;
}

export interface Undead {
  id: number;
  kind: UndeadKind;
  x: number;
  y: number;
  /** 動きの向き（ワールドの角度）。骸骨兵の盾はこの向きで受け、描く向きもこれ。 */
  heading: number;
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
  targetKind: 'none' | 'body' | 'npc' | 'resident' | 'building';
  targetId: number;
  anim: number;
  moving: boolean;
  hurtT: number;
  /** 押し戻しの残り（打たれた向きへ、数フレームかけて滑る。§38）。 */
  kbX?: number; kbY?: number;
  siteId: number;
  /** 襲いに向かっている集落（番人は -1）。 */
  sid: number;
  /** パリィで崩れる前の構え（よろめきから立ち直る時に戻す。§44）。 */
  parryGuard?: number;
  /** 湧いた時に払った一晩の強さ（数字の夜襲に畳む時に返す分）。 */
  paid?: number;
  /** 襲撃の枠の外から加わった者（そばで起き上がった屍者）が、数字の夜襲に畳む時に足す強さ。 */
  adds?: number;
  /** 夜の何番目の波で湧いたか（0〜2。§44）。番人・群れの外で湧いた物にはない。 */
  wave?: number;
  /** 波の別働隊（本隊と別の方角の場所から来た。§44）。前線は本隊にだけ作り、押し返した判定にも数えない。 */
  flank?: boolean;
  burnT: number;
  /** 倒れてからの秒（0 は生きている）。 */
  deadT: number;
  /** 討たれて騎士の亡骸（g.corpses）を残した屍騎士。滑り終えたら倒れた姿を描かない（亡骸と二人に見えないように）。 */
  corpse?: boolean;
  /** 直進で追っていて詰まった時間。 */
  stuckT: number;
  /** 場所の番人（その場所の周りから離れない）。番人の場所 ID。 */
  leash?: number;
  /** 強さの倍率（祭壇の主は場所によって違う）。 */
  power?: number;
  /** 旗持ちの骸骨の旗のそばで勢いづいている（設計書 §28）。毎フレーム数え直す。 */
  rally?: boolean;
  /** 吊られ屍が枝に吊られて待っている（設計書 §28）。dropT は落ちる予兆の残り。 */
  hang?: boolean;
  dropT?: number;
  /** 屍馬の突進（設計書 §28）：rearT は嘶く予兆の残り、dashT は突進の残り、restT は息を整える残り、chargeCd は次の突進まで。 */
  rearT?: number;
  dashT?: number;
  dashX?: number;
  dashY?: number;
  restT?: number;
  chargeCd?: number;
  /** 屍犬の群れ（設計書 §28）：pack は群れの番号、packN は群れの最初の数、slot は獲物のまわりの受け持ちの向き（ラジアン）、
   * crouchT は身を沈める予兆の残り、leapT は跳ぶ残り、flankT は回り込みに使った時間、flee は逃げている。 */
  pack?: number;
  packN?: number;
  slot?: number;
  crouchT?: number;
  leapT?: number;
  flankT?: number;
  flee?: number;
  /** 屍喰い鴉（設計書 §28）：flock は群がる亡骸の ID、flockSid はその亡骸の集落（群れを数えるため）、fly は地面からの高さ、
   * orbitA は亡骸のまわりを回る向き、diveT は急降下の経過、scatterT は散って高く舞う残り、leaveT は飛び去る経過。 */
  flock?: number;
  flockSid?: number;
  fly?: number;
  orbitA?: number;
  diveT?: number;
  scatterT?: number;
  leaveT?: number;
  /** 死者の荷車（設計書 §28）：load は積んだ亡骸の数、unloadT は次の亡骸を降ろすまでの経過、cartA は進む向き（ラジアン）、
   * halted は引き手が倒れて止まった。hitch は荷車を引く屍者が繋がれている荷車の ID と、左右の受け持ち（-1・1）。
   * rising は地に伏せた姿でうごめいてから起き上がるところ（荷車から降ろされた亡骸・弔われなかった亡骸・地面から這い出す者）。 */
  load?: number;
  unloadT?: number;
  cartA?: number;
  halted?: boolean;
  hitch?: number;
  hitchSide?: number;
  rising?: boolean;
  /** 地面の下から這い出している者の、這い出しきるまでの秒（rising の間だけ。無い者は、伏せた姿から起き上がる）。 */
  emerge?: number;
  /** 這い出しはじめてからの秒（emerge の間だけ。打たれてよろめいても止まらずに進む）。 */
  emergeT?: number;
  /** 野をさまよう地の下の名もない死者（§53）。持ち場は anchor。 */
  wander?: boolean;
  /** 弔い鐘（設計書 §28）：tollT は前に鳴ってからの秒、called はこの夜に呼び寄せた数。 */
  tollT?: number;
  called?: number;
  /** 背骨の長虫（設計書 §28）：頭（x, y）の後ろに続く節の位置。頭の通った跡をなぞってついてくる。 */
  segs?: { x: number; y: number }[];
  /** 穢れの樹（設計書 §28）：rootT は次の根までの秒、rootWarn は根が突き出るまでの予兆の残り（rootX・rootY がその場所）、
   * spikeT は突き出た根が見えている残り、fireT は幹に移った火の残り。 */
  rootT?: number;
  rootWarn?: number;
  rootX?: number;
  rootY?: number;
  spikeT?: number;
  fireT?: number;
  /** 穢れの樹：物の裏の輪郭を出し続ける残りの秒（予兆が始まるたびに満たす）と、いまの輪郭の濃さ（0〜1。薄れて現れ、薄れて消える）。 */
  seenT?: number;
  shown?: number;
  /** 祭壇の主：配下を呼んだか。 */
  summoned?: boolean;
  /** 祭壇の主：なぎ払いの向き（予備動作の始めに決める）。 */
  sweepA?: number;
  /** 特別な場所の祭壇の主（固有の名前・色・技）。 */
  boss?: SpecialId;
  /**
   * 主の系統（設計書 §51）。famished は飢えの町の見世物の獣：回りながら間合いを取り、飛びかかって押し倒し、枷の鎖で払い、
   * 深手を負うと退いて骸を食べる。ないものは特別な場所・歴史の場所の主。
   */
  form?: 'famished' | 'plague' | 'rider' | 'warden' | 'toller' | 'ossuary' | 'headsman';
  /**
   * あふれた骨の動き。shed は剣で剥がれて地面に落ちた骨（amt は戻れば癒える体力、t は戻りはじめるまでの残り、
   * ox・oy は落ちた所）。spillT は骨を撒き散らす予兆の残り、spillCd は次に撒けるまで。
   * heap は撒かれた骨から立った骸骨兵の、元の主の ID（主が崩れると共に崩れる）。
   */
  shed?: { ox: number; oy: number; amt: number; t: number }[];
  /**
   * 首切り役人の動き。sweepT は首の高さを横に薙ぐ振りかぶりの残り、chopT は振り下ろす振りかぶりの残り、
   * openT は振り終えて大斧を戻すまでの隙（この間は正面からも斬れる）。
   */
  sweepT?: number;
  chopT?: number;
  openT?: number;
  /** 首切り役人が最後に振った技（振り終えた隙の姿を描き分ける）。 */
  lastSwing?: 'sweep' | 'chop';
  spillT?: number;
  spillCd?: number;
  heap?: number;
  /**
   * 鳴り続ける鐘の動き。heaveT は鐘を鳴らす前に背を反らして振りかぶる予兆の残り、heaveCd は次に鳴らせるまで、
   * rungT は鳴らした音の輪が広がる残り（描く）、bashT は鐘で横に打つ予兆の残り。
   */
  heaveT?: number;
  heaveCd?: number;
  rungT?: number;
  bashT?: number;
  /** 鐘で横に打った後、打った姿を見せる残り（描く）。 */
  swingT?: number;
  /**
   * 守りを率いた者（夜の群れの町の主）と、その列の骸骨兵。post は列の持ち場（長の立つ所と、列の向き）、
   * standing は起きる前に列を組んだまま立っている、order は長の号令（hold は長の前に列を組む、advance は列ごと獲物へ押し出す、
   * surround は獲物を囲む）、orderT はその号令の残り、shoutT は号令を叫ぶ予兆の残り。rank は列の骸骨兵の長の ID と、列の何番目か。
   */
  post?: { x: number; y: number; a: number };
  standing?: boolean;
  order?: 'hold' | 'advance' | 'surround';
  orderT?: number;
  shoutT?: number;
  rank?: { lord: number; slot: number; n: number };
  /**
   * 火を放った騎手の動き。突進（rearT・dashT・dashX・dashY・restT）は屍馬と同じ欄を使う。
   * patrol は起きる前に町の通りを巡っている時の、次に向かう所の番号（起きると消える）。hoofT は次の蹄の音まで、
   * trailD は前に火を落としてから走った距離、struck はこの突進でもう誰かを打った、stompT は前足で踏みつける予兆の残り、
   * told は名乗った（起きた知らせを出した）。
   */
  patrol?: number;
  /** 通りを巡りはじめた時の体力（これより減ったら、打たれたと見て起きる）。 */
  patrolHp?: number;
  /** 嘶く間に決めた、駆け抜ける長さ（秒）。駆け出す時に dashT へ移す（嘶く間に dashT を入れると、まだ向きが変わるのに駆け出したと読まれる）。 */
  dashLen?: number;
  hoofT?: number;
  trailD?: number;
  struck?: boolean;
  stompT?: number;
  /** 前足で踏み下ろした姿を見せる残り（描く）。 */
  stompHitT?: number;
  told?: boolean;
  /**
   * 飢えの獣の動き。prowl は獲物のまわりを回る向き（±1）、landT は飛びかかりの後に着地して動けない残り、
   * chainT は鎖を振る予兆の残り（0 で振る）、chainCd は次に鎖を振れるまで、pin は押し倒している的、eat は食べている骸の ID と残り秒、
   * feeding は起きる前に骸を食らっている、fedAt は次に退いて食べる体力の割合。
   */
  prowl?: number;
  landT?: number;
  chainT?: number;
  chainCd?: number;
  pin?: { kind: 'body'; t: number; biteT: number };
  eat?: { id: number; t: number };
  feeding?: boolean;
  fedAt?: number;
  /**
   * 疫病の塊の動き。grabT は腹から腕を伸ばす予兆の残り（膨らむ）、slamT はのしかかる予兆の残り（落ちる影）、slamX・slamY はのしかかる所、
   * spawnT は次に膨れ屍を生むまで、gasCd は斬られて瘴気が漏れてから次に漏れるまで。
   */
  grabT?: number;
  /** 疫病の塊が腹の腕を伸ばしきった姿を見せる残り。 */
  armT?: number;
  slamT?: number;
  slamX?: number;
  slamY?: number;
  spawnT?: number;
  gasCd?: number;
  /** 速さの倍率。 */
  spd?: number;
  /** 起き上がった住民（その人の姿と名前のまま。設計書 §19）。 */
  rid?: number;
  /** 集落の騎士が起き上がった屍騎士の、亡骸と共にあった剣と鎧の段（描画だけ。強さは変えない）。 */
  gear?: { sword: number; armor: number };
  /** 土地ごとの変わり種。 */
  variant?: UndeadVariant;
  /** 枝絡み：木の間に潜んでいる。 */
  lurk?: boolean;
  /** 場所ではなく地点に縛られた番人（行方知れずの騎士の野営地）。 */
  anchor?: { x: number; y: number; r: number };
  /** 人狼（設計書 §28）：wolf は人の姿の住民 ID、scar は火で負った癒えない傷（あふれた骨も使う）、retreat は闇へ退いて癒えている、
   * backT は一撃の後に下がる残り、hopWarn は柵を跳ぶ前に身を沈める残り、hopT は柵を跳び越える残り、
   * prowlX・prowlY は獲物のいない時にうろつく先、victims はこの夜に襲った者の名前。 */
  wolf?: number;
  scar?: number;
  retreat?: boolean;
  backT?: number;
  hopWarn?: number;
  hopT?: number;
  prowlX?: number;
  prowlY?: number;
  victims?: string[];
}

export interface Animal {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  /** 動きの向き（ワールドの角度）。スプライトスタッキングのモデルを 16 方向で描く向き。 */
  heading: number;
  hp: number;
  vx: number;
  vy: number;
  state: 'idle' | 'walk' | 'run' | 'down';
  t: number;
  anim: number;
  homeX: number;
  homeY: number;
}

export type BodyAction = 'none' | 'attack' | 'dodge' | 'hurt' | 'down' | 'stagger';

/** 主人公の体（§5・§26）。乗り移った住民は g.heroRid（Body.rid）。 */
export interface Body {
  x: number;
  y: number;
  /** 向き（ラジアン、ワールド座標）。 */
  facing: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  offhand: 'shield' | 'torch';
  action: BodyAction;
  actionT: number;
  /** 攻撃が当たったか（1 振りに 1 回）。 */
  hitDone: boolean;
  /** 連撃の何段目か（0 から。§44）。comboQ は振っている間に次を押した、comboGapT は振り終えてから次の段へつなげる残り秒。 */
  combo?: number;
  comboQ?: boolean;
  comboGapT?: number;
  /** 連撃を始めた武器の種類（持ち替えたら一段目から）。 */
  comboW?: string;
  blocking: boolean;
  /** 飢えの獣に押し倒されている（by は獣の ID）。回避で蹴りとばすまで、歩けず振れない（設計書 §51）。 */
  pinned?: { by: number; kick?: boolean };
  /** 鳴り続ける鐘の音の輪の中で、すくんで動けない残りの秒（設計書 §51）。 */
  cowT?: number;
  /** 盾を構えた瞬間の、受ければ弾く（パリィ）残り秒と、次に弾けるまでの秒（§44）。 */
  parryT?: number;
  parryCd?: number;
  /** 構えを押した瞬間を保持しておく残り秒（振っている途中・当たりの止まりの間に押しても、構えられるようになった時に弾ける）。 */
  parryBuf?: number;
  /** 前のフレームに構えの入力があったか（パリィは押した瞬間だけ。押したまま振り終えて構えが戻っても弾かない）。 */
  blockIn?: boolean;
  staminaDelay: number;
  invulnT: number;
  dodgeVx: number;
  dodgeVy: number;
  moving: boolean;
  anim: number;
  /** 倒れた（一生が終わり、振り返りを待っている）。 */
  dead: boolean;
  eatCd: number;
  healedDay: number;
  /** 運んでいる資源。予備の装備と合わせた重さで数える（§61）。 */
  carrying: Partial<Stock>;
  /** 運んでいる物のうち、礼にもらった物とくれた集落（行商人。くれた集落には納め直せない。§26）。 */
  gifts?: { sid: number; res: keyof Stock; n: number }[];
  /** 武具の段階。剣 0..2、鎧 0..2、盾 0..1。 */
  gear: Gear;
  /** 手を動かしている作業（漁る・祭壇を壊す）。動くと止まる。 */
  channel: Channel | null;
  /** 特別な場所で手に入れた武具と、いま使っている物（設計書 §17）。 */
  relics: RelicId[];
  equip: { sword: RelicId | null; armor: RelicId | null; shield: RelicId | null };
  /** 担いでいる亡骸（亡骸 ID）。手作業の間は足元に下ろす（body.ts の laidCorpse）。 */
  corpse?: number | null;
  /** 溺れ屍の泥で足が重い残り秒。 */
  slowT?: number;
  /** 体力が尽きて倒れ伏している（§45）。 */
  down?: Down & { callT: number };
  /** 倒れるたびに減った最大体力（夜明けに戻る。§45）。 */
  cut?: number;
  /** つかんでいる倒れた住民（その場で傷を縛る・引きずる。§45）。 */
  grip?: number | null;
  /** 傷を縛っているか（つかんだまま立ち止まっている。描く姿のため）。 */
  binding?: boolean;
  // ---- 第6段階（設計書 §26）：主人公の体 ----
  /** 乗り移っている住民 ID。 */
  rid?: number;
  /** 家の中で夜を明かしている（建物 ID）。 */
  inside?: number | null;
}

export interface Gear {
  sword: number;
  armor: number;
  shield: number;
}

export type GearSlot = keyof Gear;

export interface Channel {
  /** 第6段階で、住民の仕事（§26 E）を足した：耕す・刈る・伐る・割る・捌く・建てる・打つ・手当て・弔う・清める・見守る・鐘。 */
  kind: 'salvage' | 'clear' | 'pyre' | 'herb' | 'tend' | 'harvest' | 'chop' | 'mine' | 'butcher' | 'build' | 'forge' | 'tendwound' | 'bury' | 'cleanse' | 'keep' | 'bell' | 'unbind' | 'swear';
  /** 打つ物（forge）。 */
  slot?: GearSlot;
  level?: number;
  /** 瓦礫の番号、場所 ID、または集落 ID（儀式）。 */
  id: number;
  t: number;
  total: number;
  /** 弔う亡骸（bury。弔い始めに弔いの場へ下ろす）。 */
  corpse?: number;
}

/** 地面に落ちている物（主人公が倒れて落とした物・空の鎧の鉄くずなど）。 */
export interface Drop {
  items?: import('./equipment').Item[];
  bag?: import('./equipment').Item;
  id: number;
  x: number;
  y: number;
  /** 袋の中身（物ごとの量）。倒れた時の荷のように、幾つもの物が一つの袋に入る。 */
  load: Partial<Record<Resource, number>>;
  /** 中身のうち礼にもらった分と、くれた集落（拾っても、その集落には納め直せない。主人公の gifts と同じ形）。 */
  gifts?: { sid: number; res: Resource; n: number }[];
}

/** 鍛冶屋が打っている物。 */
export interface ForgeOrder {
  /** NPC の騎士のために打っている（§26 J）。 */
  npc?: number;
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
  /** 祭壇の主を倒した日（その日のうちは主が現れない）。 */
  lordDownDay: number;
  /** 倒れた主の骸（火に送られるまで残る。§51）。 */
  remains?: LordRemains | null;
  /** 主の骸を火に送った焼け跡（弔った場所の印。新しい三つまで残す）。rot は組んだ薪の向き、day は燃え尽きた日（燻る間を数える）。 */
  scorch?: { x: number; y: number; rot: number; day: number }[];
  /** 穢れの広がり（祭壇からの半径）。 */
  blight?: number;
  /** 穢れの樹を倒した（二度と生えない。設計書 §28）。 */
  treeDown?: boolean;
  /** 特別な場所の報酬を受け取った（二度はもらえない）。 */
  rewarded?: boolean;
  /** 再び穢れた回数。 */
  defiled?: number;
  /** 穢れ 0..100（§20）。 */
  miasma?: number;
  /** 鎮まりかけ（主が討たれたが、穢れが 25 以上残るか、主の骸がまだ火に送られていない）。 */
  calming?: boolean;
  /** 報酬が祭壇の跡に残っている（プレイヤーのいない所で浄化された）。 */
  rewardLeft?: boolean;
  /** 一度でも浄化された（拾える資材は最初の一度だけ置く）。 */
  everPurified?: boolean;
  /** 飢えの獣が食べた骸の数（食べるほど強い。逃げ帰っても戻らない。設計書 §51）。 */
  fed?: number;
  /** 主を一度でも倒した（火を放った騎手の正体が知られている。設計書 §51）。穢れが戻っても消えない。 */
  lordKnown?: boolean;
}

/** 倒れた主の骸（§51）。 */
export interface LordRemains {
  x: number;
  y: number;
  /** 倒れた向き（ワールドの角）。 */
  rot: number;
  /** 特別な場所の主（色と大きさ）。 */
  boss?: SpecialId;
  /** 火に送った時に下がる穢れ（討った時に決める。祭壇を砕いていた頃と同じ所まで下がる）。 */
  share: number;
  /** 主のいない場所で、穢れの元の前に積んだ火（骸はない）。 */
  bare?: boolean;
  /** 火に送ってからの秒（火を付けるまでは無い）。 */
  pyre?: number;
  /** 火を付けた者の名と住民 ID（NPC の騎士。無ければプレイヤー）。 */
  by?: string;
  byRid?: number;
}

/** 廃村の瓦礫（鉄が埋もれている）。 */
export interface Pile {
  /** 場所 ID（灰の荒野や古戦場の残骸は -1）。 */
  siteId: number;
  x: number;
  y: number;
  /** 瓦礫・錆びた残骸（灰の荒野）・武具の残骸（古戦場）。 */
  kind?: 'rubble' | 'scrap' | 'arms';
  /** 埋もれている鉄（なければ IRON_PER_PILE）。 */
  iron?: number;
}

/** 調べられる壺・木箱（町の跡の崩れた家のそばと、道ばた）。設計書 §10。 */
export interface Cache {
  x: number;
  y: number;
  kind: 'pot' | 'crate';
  /** 中身（なければ空）。壺は食料、木箱は木材。 */
  res: 'food' | 'wood' | null;
  amt: number;
}

/** 墓所・廃村・特別な場所・名のある騎士の墓・疫病の出どころ。設計書 §17。 */
export type SiteKind = 'graveyard' | 'ruin' | 'special' | 'knightgrave' | 'origin';

export interface Site {
  id: number;
  kind: SiteKind;
  name: string;
  x: number;
  y: number;
  r: number;
  purified: boolean;
  /** 穢れの元の立つ所（墓所では祭壇、特別な場所と歴史の場所では真ん中の目印。崩れた大橋だけは岸辺の鎮める所）。 */
  sourceX: number;
  sourceY: number;
  /** 特別な場所の種類（特別な場所・歴史の場所）。 */
  special?: SpecialId;
  /** 歴史の町（廃村はその町、墓所はそこの死者が眠る町）。 */
  town?: number;
  /** 場所の土地の種類。 */
  biome?: number;
  /** 廃村の穢れの元（設計書 §51）。あれば祭壇の代わりにこれが sourceX/sourceY に立つ。特別な場所と歴史の場所は目印が穢れの元（world/source.ts の markSource）、墓所はまだ祭壇。 */
  source?: MiasmaSource;
  /** 処刑場の丘の柵と堀の形（設計書 §60。world/execution.ts）。 */
  enclosure?: Enclosure;
}

export type PropKind = 'tree' | 'rock' | 'bush' | 'stump' | 'gravestone' | 'ruin' | 'cliff' | 'herb' | 'landmark' | 'townmark' | 'landing' | 'wreck' | 'camp' | 'execution';

export interface Prop {
  kind: PropKind;
  variant: number;
  x: number;
  y: number;
  /** 当たり判定の半径。0 なら通れる。 */
  r: number;
  /** 採れる量。木と岩のみ。 */
  amount: number;
  /** 集落を開く時に片付けた（描かず、通れる）。 */
  hidden?: boolean;
  /** 向き（崖など、向きのある物）。 */
  rot?: number;
  /** 崖の物の、等高線の番号（terrain.cliffLevels の何番目か）。 */
  level?: number;
  /** 切り株から生え直した木の育ち（0..1。1 で育ちきり、また切れる）。育つ間は amount が 0（切れない）。 */
  grow?: number;
}

export interface LogEntry {
  day: number;
  time: string;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'death';
}

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog';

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

export interface Gate {
  ring: number;
  angle: number;
  x: number;
  y: number;
}

/**
 * 夜襲の大きさ（設計書 §33 の 13・14）：静かな夜・ふつう・騒がしい夜は夜ごとの小さな揺らぎ。
 * 大群（horde）は季節の最後の夜にだけ必ず来る（一年の最後の夜がいちばん大きい）。
 */
export type RaidSize = 'quiet' | 'normal' | 'restless' | 'horde';

/** 集落が主人公に最後に見られた時の様子（集落の一覧に出す）。 */
export interface SettlementSeen {
  day: number;
  pop: number;
  /** 見た時の段階（0〜3。§32）。 */
  stage: number;
  /** 行商人から伝え聞いた様子（自分では見ていない）。 */
  heard?: boolean;
  watch: number;
  knight: boolean;
  fallen: boolean;
}

/** 生き残りの集落。どれも聖堂を中心にする。設計書 §3・§14。 */
export interface Settlement {
  id: number;
  /**
   * 開いた後に、続くフレームで一つずつ縄を張る物（墓地・最初の畑。village.ts の update）。開いた 1 フレームが重くならないように
   * （置き場所探しは候補が数千あり、集落を開く 1 フレームで全部探すと重い）。
   */
  startPlans?: ('graveplot' | 'farm')[];
  /** 数字で進める間に採った木材の、まだ木を切った形にしていない分（growth.ts が木を切り株にする）。 */
  woodCut?: number;
  name: string;
  x: number;
  y: number;
  /** 集落の性格（土地と開いた人の職業から）。設計書 §17。 */
  kind: SettlementKind;
  /** 集落の土地の種類。 */
  biome: number;
  gates: Gate[];
  /** これまでに立てた柵の輪の土台の半径。ringLv・ringGrow・壁の ringLv はその添え字。 */
  ringRadii: number[];
  /**
   * 段ごとの、土台の輪の区画ごとの半径（囲い足した区画だけ土台より大きい。設計書 §55）。
   * 段が丸い輪なら undefined（どの区画も土台の半径）。ring.ts の ringCells。
   */
  ringShapes?: (number[] | undefined)[];
  /** 段ごとの、柵を立てない区画（ふだん渡れない深さの水・崖の上。設計書 §55）。なければ空。village.ts の markOpenSegs。 */
  openSegs?: (number[] | undefined)[];
  /** いまの柵の輪の段（ringRadii の添え字）。 */
  ringLv: number;
  /** 外へ広げている最中の輪の段。 */
  ringGrow?: number;
  /** 建てたい物の置き場所が見つからなかった（輪を広げるきっかけ）。 */
  cramped?: boolean;
  /** 数字で進める間に貯めた、落ちた町の跡を片付ける働き（秒。fallen.ts）。 */
  clearWork?: number;
  foundedDay: number;
  fallen: boolean;
  fallenDay?: number;
  /**
   * 聖都（設計書 §34）。建物はレイアウトのとおりで、柵の輪・門（gates）を持たず、広げも建て足しもしない。
   * 夜襲も大群も来ず、落ちない（いまの段階）。
   */
  holy?: boolean;
  /** 聖都の市へ食べ物を運んだ日（聖都に寄りかかる村。§56）。 */
  marketDay?: number;
  /** その日に市へ運んでいる農夫（§56）。 */
  marketRid?: number;
  /** 聖都の大工が建て直している焼けた町家と、積んだ手間（設計書 §56）。 */
  mend?: { id: number; work: number };
  /** 落ちた跡が廃村になった時の場所 ID。 */
  ruinSiteId?: number;
  stock: Stock;
  /** 見張り台・石壁の上から射る矢の数（狩人が昼に木材から作る。§36）。資材とは別に数え、交易や運搬はしない。 */
  arrows?: number;
  /** 鍛冶屋が打っている物（主人公の頼んだ物か、NPC の騎士の物）。 */
  forge: ForgeOrder | null;
  /** 今夜の襲撃。 */
  raid: { budget: number; spawned: number; size: RaidSize; banners?: number; horses?: number; packs?: number; carts?: number; bellRolled?: boolean; worms?: number; swarms?: number; graveRolled?: boolean; armors?: number; waves?: number[]; /** 波ごとの別働隊の場所（来ない波は -1。§44） */ flanks?: number[]; /** 別働隊の場所を選んだ時の本隊の場所（本隊が選び直されたら、別働隊も見直す） */ flankOf?: number[]; /** 今の波（時で決まる。鐘が呼んだ屍者が加わる波） */ now?: number; /** 屍者を引いた時に借りた、まだ湧いていない屍者の数（§44） */ owed?: number; /** 日暮れに組んだ群れの、強さ 1 あたりの死霊の見込みの数（数字で決める夜明けに、夜のうちに浄められた場所で変えない） */ wraithShare?: number; /** 一人ずつ動いた後に数字へ畳んで返した死霊の数（もう家の中の人を襲った。夜明けに死霊の分を数え直さない） */ wraithBack?: number } | null;
  raidsSurvived: number;
  /** 段階の移り変わり（届いた日と段階。上がった時だけ足す。§32）。始まりの段階が先頭。 */
  stages: { day: number; i: number }[];
  /** 頂を決める記録（埋葬・火葬・治療・迎えた人・収穫・鍛冶・清めた祭壇・司祭。§32。game/tally.ts）。 */
  tally: Partial<Record<import('./tally').TallyKey, number>>;
  /** 守って倒れた騎士（聖堂の前に剣が立つ。§32。game/keepsakes.ts）。 */
  swords: { rid: number; name: string; day: number; where: string }[];
  /** 鐘を鳴らして越えた夜の数（鐘楼に祈りの帯を結ぶ。§32）。 */
  bellNights: number;
  /** 聖堂の灯が一つ増えた日と、祈りの帯が一段増えた日（これまでの早送りで、その年までの分だけ描く。keepsakes.ts）。 */
  lampDays?: number[];
  ribbonDays?: number[];
  /** 夕暮れに鐘が鳴った日（朝や昼に鳴らした鐘は、鐘で越えた夜に数えない）。 */
  duskBellDay?: number;
  /** 次に開拓者・移り住む人を出せる日。 */
  nextPioneerDay: number;
  nextMigrantDay: number;
  /** 主人公が最後に訪れた時の様子（訪れたことがなければ undefined）。 */
  seen?: SettlementSeen;
  /** 落ちた時の最後の記録（設計書 §19）。 */
  fallRecord?: FallRecord;
  /** 遠くの集落の司祭が最後に清めに出向いた日（§20）。 */
  cleanseDay?: number;
  /** 鐘つきが鐘を鳴らした日（§26 G）。 */
  belledDay?: number;
  /** 夜襲で人を失った日（その夜の日付。§15 の 6：大きな被害の後は、しばらく襲撃が和らぐ）。 */
  lossDay?: number;
  /** 篝火に薪をくべた日（夕暮れに一日一度。§6）。 */
  fireDay?: number;
  /** 死霊に命を啜られて死んだ人の数（家々の間に篝火を足す。§36）。 */
  wraithDead?: number;
  /** 夜に建物が破られた日（数字の夜襲で夜明けに決まった被害も、その夜の日付）。騎士が誓いを破ったかを確かめるのに使う（§29）。 */
  harmDay?: number;
  /** 最後に誰かがこの聖堂で誓いを立てた日（§29）。 */
  oathDay?: number;
  /** 騎士のいない集落の見張りが、最後に祭壇に挑んだ日（§29）。 */
  watchAssaultDay?: number;
  /** 騎士がいなくなった日（§26：誓いの機会）。 */
  knightGoneDay?: number;
  /** 最後に人狼が人を襲った夜（その日。噂のもと。設計書 §28）。 */
  wolfDay?: number;
  /** 獣に人を奪われて、守り手が獣を待ち構えている間に奪われた人の数と、最後に奪われた夜（遠くの集落。設計書 §28）。 */
  wolfLost?: number;
  wolfLostDay?: number;
}

/** その年の名前の候補になる出来事（設計書 §27）。年ごとに rank が一番小さく、早い物が名前になる。 */
export interface YearMark {
  day: number;
  /** 1 集落が落ちた・2 祭壇が砕かれた・3 集落が開かれた・4 騎士が生まれた／永く倒れた・5 自分の集落で一夜に三人以上が死んだ。 */
  rank: number;
  /** 「灰原村が落ちた」（後ろに「年」を付けて名前にする）。 */
  text: string;
}

/** 陥落した集落の最後の記録。 */
export interface FallRecord {
  /** 最後に死んだ人。 */
  last: string;
  lastCause: string;
  /** その集落で死んだ人の数と、名前（新しい順に 8 人まで）。 */
  deaths: number;
  names: { name: string; day: number; cause: string }[];
  /** 逃げ延びた人。 */
  fled: string[];
  /** 開いた日。 */
  founded: number;
  peak: number;
}

/** NPC の騎士（聖堂で誓いを立てた住民の体）。設計書 §14・§29。 */
export interface NpcKnight {
  /** 頭の上の吹き出し（住民の sayText と同じ。設計書 §41）。 */
  sayText?: string | null;
  sayT?: number;
  id: number;
  name: string;
  /** 誓った集落。 */
  sid: number;
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  action: 'none' | 'attack' | 'hurt' | 'down';
  actionT: number;
  hitDone: boolean;
  /** 鳴り続ける鐘の音の輪の中で、すくんで動けない残りの秒（打たれても縮まない。設計書 §51）。 */
  cowT?: number;
  cooldown: number;
  /** 剣の連撃の、今振っている（振った）段と、次の段につなげられる時（nowOf の時。§44） */
  combo?: number;
  comboUntil?: number;
  /** スタミナ（主人公と同じ決まり。arms.ts）と、戻り始めるまでの秒。満ちていれば持たない。 */
  stamina?: number;
  staminaDelay?: number;
  /** 跳び退いている間（回避。主人公と同じ決まり。arms.ts の DODGE）。 */
  dodge?: import('./arms').Dodge;
  anim: number;
  moving: boolean;
  /** 倒れた（その場で死ぬ。§29：もう目覚めない）。 */
  dead: boolean;
  /** 二度と戻らない（dead と同じ時に立つ）。 */
  gone: boolean;
  gear: Gear;
  /** 昼に番人を減らしに行く場所 ID（なければ -1）。 */
  patrol: number;
  /** 最後に番人を減らしに出かけた日。 */
  patrolDay: number;
  /** 最後に経路を求めた先。 */
  pathFor: string;
  path: number[];
  healedDay: number;
  /** 祭壇に挑みに行っている場所 ID（§20）。 */
  assault?: number;
  /** 元の住民（§26 I：NPC の騎士も、名前・家族・記録を持つ住民）。 */
  rid?: number;
  /** 主人公と共に、祭壇の主と本当に斬り合っている場所 ID（§26 J）。 */
  duel?: number;
  /** 討った主の骸に木を積んでいる秒（§51）。 */
  pyreT?: number;
  /** 連れていく見張りの数（§26 J）。 */
  escort?: number;
  /** 最後に祭壇に挑んだ日。 */
  assaultDay?: number;
  /** 鎮まった廃村へ鉄を取りに行っている（§26 I）。phase：0 行く・1 掘る・2 戻る。got は担いでいる鉄。 */
  haul?: { site: number; phase: 0 | 1 | 2; t: number; got: number };
  /** 最後に鉄を取りに出た日（一日一度）。 */
  ironDay?: number;
  /** 付き添っている旅人の住民 ID（§26 I）。 */
  guardRid?: number;
  /** 呪われた騎士が獣の姿で外にいる間は PROWLING（住民・主人公と同じ。その間、体はどこにもいない。§28）。 */
  inside?: number | null;
}
