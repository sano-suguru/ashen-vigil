// ゲーム全体の状態と、1 tick の進行。
// 世界にはいくつもの集落があり（設計書 §3）、主人公の近くの集落だけを住民一人ずつ動かす（LOD）。
import { nextLightFrame, makeLightCache } from './light';
import { Rng } from '../core/rng';
import { dist } from '../core/math';
import { World } from '../world/world';
import { FlowField, landParts, resetPathJobs, type PathJob } from '../world/nav';
import { SAVE_KEY, AUTOSAVE_KEY, RECORDS_KEY, EXPLORE_W as EXPLORE_W_, EXPLORE_H as EXPLORE_H_, EXPLORE_CELL as EXPLORE_CELL_, DAYS_PER_SEASON } from './constants';
// 毎フレーム使うのでローカル変数にコピーする（Vitest では、import した値を使うたびにプロパティ参照に変換されて遅い。AGENTS.md）。
const EXPLORE_W = EXPLORE_W_, EXPLORE_H = EXPLORE_H_, EXPLORE_CELL = EXPLORE_CELL_;
import { ringLv, lineOf, reachR } from './ring';
import { AGE_DAYS, type Clock, isNight, dayLen, nightLen, phaseName, seasonOf, seasonDay, seasonStart, yearStart, eraOf, eraText, makeCalendar, type WorldCalendar } from './time';
import * as Lore from './lore';
import * as Tips from './tips';
import * as DeathMoment from './deathmoment';
import type { BirthKind } from './types';
import type { Building, BuildingType, Resident, Undead, Animal, Body, LogEntry, Weather, LifeNote, Drop, SiteState, Settlement, NpcKnight, Site, Pile, Cache, Corpse, Remains, Deed, Scorch, PersonRecord, YearMark } from './types';
import { kanjiNum, type LoreRecord } from '../world/history';
import type { UndeadKind } from '../art/kinds';
import type { Weapon } from './height';
import { BUILD_DEFS, lotOf, isLine as isLine_, isRemnant, isStore, placeDoor } from './buildings';
import type { SfxName } from '../audio/audio';
import type { Wards } from './holywards';
import * as Holy from './holy';
import { LOOK_COUNTS, type Job } from '../art/kinds';
import { MALE_NAMES, FEMALE_NAMES } from './lines';
import * as Kin from './kin';
import * as Village from './village';
import * as Fallen from './fallen';
import * as Residents from './residents';
import * as Growth from './growth';
import * as BodySys from './body';
import * as Gate from './gate';
import * as Sortie from './sortie';
import * as Watch from './watch';
import * as UndeadSys from './undead';
import * as Wildlife from './wildlife';
import * as Wander from './wander';
import * as Notice from './notice';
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
import * as Oath from './oath';
import * as Werewolf from './werewolf';
import * as Downed from './downed';
import * as Hands from './hands';
import * as Wx from './weather';
import { IRON_PER_PILE } from '../world/world';
import { KIND_HOUSES } from './character';
import { TRAITS } from '../world/traits';

/** 当たり方（当たりの閃きの形を分ける。§38）。 */
export type Strike = 'cut' | 'pierce' | 'blunt';

/** 住民の放った矢・石（Game.shots）。 */
export type Shot = ({ aid: number; uid?: undefined; w?: undefined } | { uid: number; w: Weapon; aid?: undefined })
  & { t: number; rid?: number; hit: boolean; dmg: number; style: 'pierce' | 'blunt'; fx: number; fy: number; fly?: Fx };

export interface Fx {
  kind: 'spark' | 'blood' | 'dust' | 'text' | 'burn' | 'heal' | 'herb' | 'sweep' | 'ash' | 'mud' | 'gas' | 'arrow' | 'stone' | 'chips' | 'impact' | 'stain' | 'flock' | 'wind' | 'heat' | 'parry' | 'crack';
  x: number;
  y: number;
  z: number;
  t: number;
  life: number;
  angle?: number;
  /** なぎ払いの跡（'sweep'）の半径と、弧の広さ（負なら、振り抜く先が角の小さい側）。なければ 40 と 2.6。 */
  r?: number;
  span?: number;
  text?: string;
  color?: string;
  /** 当たりの閃きの形（§38）：斬る（剣・斧）・突く（槍・矢）・打つ（棒・槌・石）。 */
  style?: Strike;
  /** 血が落ちる高さ（立っている面まで）。なければ z（地面まで）。 */
  fall?: number;
  /** 高い所で散った血・放った矢と石の、上っている台・壁と体の高さ（描く時に、出る所を体と同じだけずらす）。 */
  perch?: { bid: number; z: number; body: number };
  /** とどめの一撃の火の粉・血（§44）：多く、遠くまで散る。 */
  big?: boolean;
  /** 矢・落とす石の行き先（kind が 'arrow'・'stone' の時。x・y・z から飛ぶ）。 */
  tx?: number;
  ty?: number;
  tz?: number;
  /** 矢が飛ぶ秒（kind が 'arrow' の時）。life がこれより長ければ、着いた後は地面に刺さったまま残る（外れた矢。§36）。 */
  fly?: number;
}

/** 音楽に知らせる人生の出来事（設計書 §35。音の側が拾う。保存しない）。 */
export type MusicCue = 'lament' | 'death' | 'heir';

export interface SfxEvent {
  name: SfxName;
  x: number | null;
  y: number | null;
  volume?: number;
  /** 鳴らすまでの秒（いくつも一度に崩れた時に、ずらして鳴らす）。 */
  delay?: number;
}

/** 新しい世界の始め方（設計書 §26）。 */
export interface GameOpts {
  /**
   * 主人公の生まれ。'choose' は生まれの候補を作り、主人公を置かずに待つ（遊ぶ時。プレイヤーが選んだら birth.beginAs）。
   * 'lottery' は候補からランダムに一人を選ぶ（画面のないツール）。省略時と 'knight' は、始まりの町で誓いを立てた大人の騎士（開発とテストの既定。§29）。
   */
  birth?: BirthKind | 'lottery' | 'choose' | 'knight';
  /** その世界で初めての一生（穏やかな生まれだけを引く。§26 A）。 */
  first?: boolean;
}

/** 一生が終わった（振り返りを待っている）。 */
export interface LifeOver {
  rid: number;
  day: number;
  cause: string;
}

/** 決まりのために灯りの一覧を作り直す間（秒）。 */
const LIGHT_REFRESH = 0.1;
/** 夜明けの仕事の残り（Game.dawnStage）のうち、川の様子を変える段。 */
const RIVER_STAGE = 3;
/** 冬のうち、川が岸の縁だけ凍っている初めの日の割合（設計書 §48「季節」）。 */
export const ICING_SHARE = 0.4;

/** セーブデータのバージョン（§29：セーブデータの形式を変えたら一つ上げる。バージョンが違うセーブデータは読まずに捨てる）。 */
export const SAVE_VERSION = 111;
/** 取り払われた建物のコピーを残す年数（主人公の一生より長く）と、数の上限（セーブデータを膨らませない。超えたら古い物から捨てる）。 */
const GONE_KEEP_YEARS = 100, GONE_MAX = 400;

export interface SaveData {
  version: number;
  seed: number;
  clock: Clock;
  rng: number;
  nextId: number;
  props: number[];
  /** 生え直した木：[物の番号, 育ち, 姿, 片付けたか（1 なら建物や柵の輪に覆われて隠した若木）]。 */
  regrown: [number, number, number, number][];
  settlements: Settlement[];
  homeSid: number;
  buildings: Building[];
  gone: Building[];
  residents: Resident[];
  npcs: NpcKnight[];
  undead: Undead[];
  animals: Animal[];
  body: Body;
  log: LogEntry[];
  chronicle: LogEntry[];
  wx: Wx.WxState;
  dawnStage: number;
  explored: string;
  sites: boolean[];
  extraSites: Site[];
  extraPiles: Pile[];
  /** 遊んでいる間に増えた壺・木箱（落ちた集落の跡）。 */
  extraCaches: Cache[];
  /** 最後の集落が落ちた日（生き残りの集落が一つもない間だけ。§30）。 */
  emptySince: number | null;
  stats: { killed: number; deaths: number; births: number };
  piles: number[];
  /** 調べた壺・木箱の番号。 */
  opened: number[];
  drops: Drop[];
  siteState: SiteState[];
  nextFoundDay: number;
  loreSeen: string[];
  sighted: number[];
  townBag: number[];
  corpses: Corpse[];
  remains: Remains[];
  deeds: Deed[];
  extraLore: LoreRecord[];
  missingRest: boolean;
  campNight: number;
  abstractT: number;
  killedAtDusk: number;
  deathsAtDusk: number;
  scorches: Scorch[];
  riverMode: World['riverMode'];
  /** 前の世界から来る人物（まだ門に着いていない）。 */
  incoming: PersonRecord[];
  /** この世界の記録で開いたページ（陥落した集落の ID）。 */
  fallSeen: number[];
  /** 住民の助言（§21）：もう聞いた場面と、言う機会を待っている場面。 */
  tipsSeen: string[];
  tipsPending: string[];
  lifeOver: LifeOver | null;
  life: LifeState;
  yearMarks: YearMark[];
  /** 世界に呪われた者が最後にいた日（呪われた流れ者の間隔。設計書 §28）。 */
  wolfFree: number;
}

/** 一生と一生をまたいで覚えること（§26）。 */
export interface LifeState {
  /** この世界で生きた主人公（住民 ID。古い順）。 */
  lives: number[];
  /** 最後に時を流した日（流す仕組みはテストとツールだけが使う）。 */
  flowDay: number;
  /** 同じ季節の子（住民 ID）。 */
  peers: number[];
  /** 主人公の一生が始まった日（乗り移った日）。 */
  since: number;
  /** 初めて遊ぶプレイヤーの、穏やかな最初の一生で始まった世界か（最初の季節の大群を抑える。§33 の 30）。 */
  gentle?: boolean;
  /** 人生と人生の間の時（§33 の 20）。流す前に保存し、流し終えたら結びを残す。続ける人を選んだら消す。 */
  interlude?: import('./flow').Interlude;
  /** 騎士の主人公が、誓った集落を遠く離れて過ごした夜（その夜の日。§29）。 */
  awayNight?: number;
  /** 誓いの機会で止めた（集落と、騎士がいなくなった日）。 */
  riteSeen?: string[];
  /** 最後に結婚の申し出が来た日。 */
  proposalDay?: number;
  /** まだ答えていない結婚の申し出（申し出た住民 ID）。 */
  proposal?: number;
  /** 老いの最期の日（この日の夕暮れに息を引き取る）。 */
  lastDay?: number;
  /** 珍しい経歴が、この世界で何人に出たか。 */
  titles?: Record<string, number>;
  /** 振り返りで経歴を数え終えた人。 */
  counted?: number[];
}

export class Game {
  /** 開発用の撮影ページだけが登録するイベントハンドラ。セーブ対象外。 */
  declare onCapture?: (event: import('./capture-event').CaptureEvent) => void;
  /** 連撃の先頭から連続で命中した段数。撮影用チェックポイントにのみ保存する。 */
  declare captureComboHits?: number;
  /** 撮影中に建てた建物のシーン内の名前と、その世界での ID。 */
  declare captureBuildings?: Map<string, number>;
  /** 矢・石・住民の攻撃は、盾や鎧による軽減後のダメージが確定するまで攻撃者を保持する。 */
  declare captureImpact?: { type: 'arrowHit' | 'stoneHit' | 'residentHit'; actor?: number };
  world: World;
  rng: Rng;
  clock: Clock = { day: 1, t: 0 };
  /** 世界の暦（季節ごとの日数と紀年の基点。time.ts）。世界から決まるので保存しない。 */
  cal: WorldCalendar;
  nextId = 1;
  settlements: Settlement[] = [];
  /** 主人公の自分の集落（住んでいる集落。騎士は誓った集落に住む）。 */
  homeSid = 0;
  buildings: Building[] = [];
  residents: Resident[] = [];
  npcs: NpcKnight[] = [];
  undead: Undead[] = [];
  /** 野の濃さのマス（§53。場所の穢れから作り直せるので保存しない）と、さまよう死者を這い出させる間合い。 */
  wild: { key: number; grid: Float32Array } | null = null;
  wanderT = 0;
  /** 今夜（今日）、野の区切りごとに這い出させた数（§53。昼夜で数え直す。保存しない：読み込み直すと、その夜の分は数え直しになる）。 */
  wanderSpent: { key: number; used: Map<number, number> } | null = null;
  animals: Animal[] = [];
  body: Body;
  log: LogEntry[] = [];
  chronicle: LogEntry[] = [];
  /** 天気の移り変わり（§49。weather.ts）。 */
  wx: Wx.WxState = Wx.fresh();
  /** 今の天気。書き換えると、移る途中を飛ばしてすぐその天気にする（テストとツールのため）。 */
  get weather(): Weather {
    return this.wx.now;
  }
  set weather(w: Weather) {
    this.wx.now = this.wx.from = w;
    this.wx.mix = 1;
    // 決めてあった先の天気は前の天気から決めたので捨てる（兆しの空が残らないように）。決め直しはしない
    // （思い出の場面が毎フレーム書き換えるので、乱数を引き直さない）。夕方に決めた夜の天気（明け方の霧も）も
    // 捨てるので、その夜は兆しも霧もない天気になる（ツールとテストのためだけの近道）。捨てた春一番は、まだ吹かせる。
    if (this.wx.plan.some((e) => e.mark === 'gale')) this.wx.galeDue = true;
    this.wx.plan = [];
  }
  /** 雨のたまり具合で川の様子が変わった（フレームの終わりに applyWeather で川を変える）。 */
  riverDue = false;
  /** ミニマップの踏破（32 単位ごと）。 */
  explored: Uint8Array;
  /** 最後の集落が落ちた日。生き残りの集落が一つもない間だけ持つ（世界は終わらない。§30）。 */
  emptySince: number | null = null;
  stats = { killed: 0, deaths: 0, births: 0 };
  /** 瓦礫ごとの、残っている鉄。 */
  piles: number[] = [];
  /** 壺・木箱ごとの、調べたか（world.caches と同じ並び）。 */
  cacheOpen: boolean[] = [];
  /** 地面に落ちている物（主人公が倒れて落とした物・空の鎧の鉄くずなど）。 */
  drops: Drop[] = [];
  /** 場所ごとの状態。 */
  siteState: SiteState[] = [];
  /** 次に新しい集落が開かれてよい日。 */
  nextFoundDay = 5;
  /** 開いた古い記録（設計書 §17）。 */
  loreSeen: string[] = [];
  /** 見えた目印（場所 ID）。 */
  sighted: number[] = [];
  /** 流れ者の生まれた町のシャッフルバッグ。 */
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
  /** 前の世界・エクスポートした記録から来る人物（数日のうちに門に来る）。 */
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
  /** 世界に呪われた者が最後にいた日（呪われた者のいない日が続くと、呪われた流れ者が来やすくなる。設計書 §28）。 */
  wolfFree = 1;
  /** 夕暮れの時点で、自分の集落で死んでいた人の数（一夜の死者を数える。保存しない）。 */
  private duskDead = -1;
  /** 時が流れている（§26 D。保存しない）。 */
  flowing: import('./flow').FlowState | null = null;

  // ---- 保存しない一時的な状態 ----
  /** 建てる場所が見つからなかった（集落と種類ごとに、その日）。同じ日に何度も探さない。 */
  planFail = new Map<string, number>();
  /** planFail を保持している日（日が変わったら planFail を空にする）。 */
  planFailDay = -1;
  // 各システムの刻みと保持する値。モジュールに置くと、読み込み直した時（同じページで新しい Game を作る）に前のゲームの値を持ち越すので、ここに置く。
  /** 遠くの集落を数字で進める刻みの溜まり（life.ts。保存して、読み込み直しても同じ時に進める）。 */
  abstractT = 0;
  /** 夕暮れの時点の、倒した数と死んだ数（夜明けの知らせで一夜の数を出す。undead.ts。夜の間に保存しても、夕暮れから数える）。 */
  killedAtDusk = 0;
  deathsAtDusk = 0;
  /** 行方知れずの騎士の野営地で、屍騎士が起き上がった日（undead.ts。読み込み直した同じ夜に、また起き上がらせない）。 */
  campNight = -1;
  /** 次の屍犬の群れの番号（undead.ts）。読み込んだ時は、残っている群れの番号の次から。 */
  packSeq = 1;
  /** 集落ごとの、弔えない亡骸の知らせを出した日（residents.ts。保存しない：読み込み直した日にもう一度知らせるだけ）。 */
  noRiteWarned = new Map<number, number>();
  /** 主人公が獣の姿で夜を過ごしたあと、野で目を覚ました（werewolf.ts。main.ts が拾う）。 */
  wokeAfield = false;
  /** 訪ねた場所を拾う間引き（lore.ts）と、主人公のまわりに気づく間引き（hero.ts）。保存しない（読み込み直すと、すぐに一度見る）。 */
  loreVisitT = 0;
  heroNoticeT = 0;
  /** 話している最中の助言と、助言の間引き（tips.ts。保存しない）。 */
  tipSpeaking: { id: Tips.TipId; rid: number; lines: string[]; i: number; t: number } | null = null;
  /** 非常時に途中でやめ、話し直しを待つ手引き（できごとには残してあるので、話し直す時は残さない）。保存しない。 */
  tipsCut: Tips.TipId[] = [];
  tipCheckT = 0;
  tipRestT = 0;
  jobT = 0;
  /** 主人公が決めるのを待っている、感染した家族（匿うか外へ出すか。§26 K）。 */
  pendingHide: number[] = [];
  /** 集落ごとのアンデッドのフローフィールド。 */
  flows = new Map<number, FlowField>();
  /** 集落へ向かう流れを使えない屍者が、人を追う間だけ使う道。 */
  undeadPaths?: WeakMap<Undead, { goal: number; path: number[]; index: number; until: number }>;
  flowDirty = true;
  flowTimer = 0;
  navDirty = true;
  /** 門のマス（門の建物 ID ごと。歩けるマスを作り直すたびに記録し直す。gate.ts）。 */
  gateCells = new Map<number, number[]>();
  /** 歩けるマスの上で、門が開いているか（門の建物 ID ごと）。 */
  gateNavOpen = new Map<number, boolean>();
  /** 夜などに、通る者のために少し開けている門と、閉めるまでの秒数。 */
  gateAjar = new Map<number, number>();
  /** 突き当たった者が、開けてもらうのを待っている門と、待った秒数。 */
  gateKnock = new Map<number, number>();
  /** このフレームに、誰かが突き当たった門。 */
  gateKnocked = new Set<number>();
  /** 閉めたいが、門の中に誰かいて閉められずにいる門。 */
  gatePending = new Set<number>();
  /** 門の戸の動き（門の建物 ID ごと。kind は開け放つか片戸を少し開けるか、t は 0 閉じている〜1 開き切った。gate.ts）。 */
  gateSwing = new Map<number, { kind: 'open' | 'ajar'; t: number }>();
  /** 開け始めて、まだ開き切っていない門。 */
  gateOpening = new Set<number>();
  /** 主人公が外から叩いた門と、閂を外して開けるまでの残りの秒数。 */
  gateCall = new Map<number, number>();
  /** 夜番（集落ごと。その夜の日付と、選んだ住民。watch.ts。保存しない）。 */
  watchDuty = new Map<number, { day: number; rids: number[] }>();
  /** 住民ごとの、夜番に立った回数と最後に立った夜（交代のため。保存しない）。 */
  watchServed = new Map<number, { n: number; last: number }>();
  /** 集落ごとの、前の夜に破られた柵の場所（夜番の持ち場に加える）。 */
  watchBreach = new Map<number, { x: number; y: number }>();
  /** 夜の手当てを受けた夜（住民 ID → 日。一人一晩に一度。§40）。保存しない。 */
  nightTended = new Map<number, number>();
  /** 包帯を巻いた日（住民 ID → 日。次の夜明けまで巻いた姿。§40）。保存しない。 */
  bandaged = new Map<number, number>();
  /** 夜の聖堂で手当てしている時刻（聖堂の建物 ID → 日×1e4＋秒。窓の灯を強める。§40）。保存しない。 */
  chapelTend = new Map<number, number>();
  /**
   * 高い所（見張り台・石壁の上）に上がっている者と、その持ち場（住民の ID ごと。主人公も、主人公である住民の ID の所に入る。
   * 主人公の記録には弓の引き具合などが添えてある。watch.ts の heroAloft）。up は登っている途中か降りている途中か（描く向きに使う）。
   * 高さ（地上・途中・上）はここから height.ts が返す。保存しない（§36）。
   */
  watchPerch = new Map<number, import('./watch').Aloft>();
  /**
   * 敵に気づいているか（設計書 §10。notice.ts。保存しない）：亡者の ID から、見失ったあと赤が残る秒。
   * noticeT は乱数を引く間の経過、noticeRng は気づきの乱数（世界の乱数とは別。見え方だけに使うので、成り行きを変えない）。
   * startleT はすぐそばで初めて気づいてはっとしている残り、startleGap は次にはっとできるまで、startleA は身を引く向き。
   */
  foeSeen = new Map<number, number>();
  noticeT = 0;
  noticeRng: Rng;
  startleT = 0;
  startleGap = 0;
  startleA = 0;
  /** 手持ちの弓の狙いと放った直後の動作。引いたまま保存しても勝手に放たない。 */
  bowAim: { draw: number; tx: number; ty: number; aim: number | null; animal: number | null; blocked: boolean; ammo: 'bow' } | null = null;
  bowLoose = 0;
  /** 主人公が放ち、まだ着いていない矢と石（着いた時に、狙った敵がそこにいれば当たる。§36。保存しない）。 */
  heroShots: { x: number; y: number; uid: number | null; ground?: boolean; animal?: number | null; rid: number | null; arrow?: Fx; t: number; dmg: number; stone: boolean; fx?: number; fy?: number }[] = [];
  /**
   * 住民の放った矢・石で、まだ着いていない物（保存しない。residents.ts の landShots）。当たり外れは放つ時に決め、
   * 傷・倒れる・逃げるは着いた時に出す（敵が飛ぶ間に届かない所へ移っていれば、当たる矢・石も効かない）。
   * 的は獣（aid）か敵（uid）。w は敵を狙った攻撃（届くかを測る。height.ts）、rid は敵を射た者（当てた時に技が伸びる）、
   * fx・fy は放った所、fly は飛んでいる矢・石の見た目。
   */
  shots: Shot[] = [];
  /** 飛んでいる当たり矢・石が敵ごとに与える傷の合計と、数えたフレーム（保存しない。residents.ts の doomed）。 */
  shotsIn = { frame: -1, dmg: new Map<number, number>() };
  /**
   * 警鐘（集落ごと。保存しない。watch.ts）：駆けつける所・敵がいなくなってからの秒・叫び直すまでの秒・
   * この警鐘で記録した破れ目（同じ所の叫び直しを見分ける）。
   */
  watchAlarm = new Map<number, { x: number; y: number; quiet: number; hush?: number; told?: import('./watch').Told[] }>();
  /** 昼に鴉を射ている狩人と、弓を手にしている時刻の終わり（保存しない。residents.ts の shootCrows）。 */
  crowShot = new Map<number, number>();
  /**
   * 負荷の記録（src/perf）が、各システムにかかった時間を測る区切り（保存しない）。
   * 画面のない sim・テストでは null のままで、測らない。
   */
  timing: { begin(): void; mark(name: string): void } | null = null;
  /**
   * 夜明けの仕事の残り（夜明けの 1 フレームを軽くするため、重い仕事を続くフレームへ一つずつ回す）。
   * 4：木の伐採と育ち（Growth.onDawn）、3：川の様子（applyWeather。フレームの終わりに変える）、2：陸のつながりを数え直す（川を変えた後）、
   * 1：獣を増やす（川を変えた後の通行で置く）。0 は残りなし。
   */
  dawnStage = 0;
  /**
   * 求めかけの旅の経路（travel.ts。遠い経路は何フレームかに分けて求める）。持ち主の旅人と、求め始めた時の行き先。
   * 保存しない（読み込んだら、待っている旅人の経路を初めから求め直す）。
   */
  tripPlan: { rid: number; tx: number; ty: number; job: PathJob } | null = null;
  /** このフレームに住民の経路探索が調べてよい残りのマスの数（residents.ts の PATH_BUDGET）。フレームの外（確かめなど）では限らない。 */
  pathBudget = Infinity;
  /** 直前の Residents.walkTo が経路探索で調べたマスの数（経路を求めなかったら 0）。保存しない。 */
  walkNodes = 0;
  /** 直前の Residents.walkTo が経路探索をして、経路が見つからなかったか（上限で打ち切った時も。経路を求めなかったら false）。保存しない。 */
  walkNoPath = false;
  /** 経路探索の量を使い切ったフレームに、住民が経路を待ち始めたフレーム（住民ごと。経路を求めたら・夜明けに消す）。保存しない。 */
  pathWaits = new Map<number, number>();
  /** 進めたフレームの数（1 フレームに一度だけ数えるため）。保存しない。 */
  frame = 0;
  /** 経路探索の量がなくても、待ちすぎた住民が経路を求めたフレーム（1 フレームに一人まで）。保存しない。 */
  pathForced = -1;
  /** persist した回数（保存しない。負荷の記録が、直前に保存したかを見る）。 */
  persists = 0;
  /** 灯りの一覧を作り直してからの秒と、灯りの一覧のキャッシュ（light.ts。保存しない）。 */
  lightT = 0;
  lights = makeLightCache();
  /** 探った所を最後に塗った時の、主人公のマス（updateExplored。保存しない）。 */
  private exploredX = NaN;
  private exploredY = NaN;
  /** 家の中で死霊に襲われた人の叫び（集落ごと。近くの夜番と騎士だけが駆けつける。保存しない。watch.ts）。 */
  watchCry = new Map<number, { x: number; y: number; t: number }[]>();
  /** 外から叩かれている柵・門（集落ごと。夜番と見張りがその内側へ寄る。保存しない。watch.ts）。 */
  watchStruck = new Map<number, import('./watch').Struck[]>();
  /** 今夜もう叩かれたと数えた柵（一晩に一度だけ数える。夜明けに空にする。保存しない。watch.ts）。 */
  watchStruckTonight = new Set<number>();
  /** 叩かれている柵へ寄りに行っている守り手と、その柵（住民ごと。保存しない。residents.ts）。 */
  watchStruckGoing = new Map<number, import('./watch').Struck>();
  /** 夜の守り手がいま狙っている敵（住民 ID → 敵の ID。目移りしないため。§47）。保存しない。 */
  watchFoe = new Map<number, number>();
  /** 人の側が気づいた振りかぶりを弾くか（'r' + 住民 ID・'n' + 騎士 ID → 決め。brawl.ts。§44）。保存しない。 */
  parryPlan = new Map<string, import('./brawl').ParryPlan>();
  /** 武器を持つ住民と騎士の、盾か松明か（hands.ts。夜の間だけ）。 */
  hands = new Map<string, import('./hands').Hand>();
  /** 夜の守り手が、道が見つからずに少しの間狙わない敵（住民 ID → 敵の ID → 狙わない終わりの時。夜明けに空にする。保存しない。§46）。 */
  watchFoeSkip = new Map<number, Map<number, number>>();
  /** 夜の守り手が、寄る先（回り込む先など）へ道が見つからず、少しの間まっすぐ寄る敵（住民 ID → 敵の ID → 終わりの時。夜明けに空にする。保存しない。§46）。 */
  watchApSkip = new Map<number, Map<number, number>>();
  /** 歩いて着けなかった、叩かれている柵の寄る所（住民ごと・その夜だけ。夜明けに空にする。保存しない。residents.ts）。 */
  watchStruckSkip = new Map<number, { x: number; y: number }[]>();
  /** 歩いて着けなかった持ち場と、着けずに止まった所・その時の地面のバージョン（住民ごと・その夜だけ。そこで立つ。夜明けに空にする。保存しない。residents.ts）。 */
  watchPostHold = new Map<number, { x: number; y: number; sx: number; sy: number; day: number; nav: number }>();
  /** 夜（夜番明けの朝）に家（籠もる所）へ歩いて着けないと分かった住民と、その日・夜か（その間は止まった所で待つ。夜明けに空にする。保存しない。residents.ts）。 */
  homeHold = new Map<number, { day: number; night: boolean }>();
  /** 叩かれている柵のために登った高い所（住民ごと。叩かれなくなったら降りて持ち場へ戻るため。保存しない。residents.ts）。 */
  watchStruckPerch = new Map<number, object>();
  /** 前線の持ち場で登った高い所（住民ごと。前線が解けたら降りて持ち場へ戻るため。§44。保存しない。residents.ts）。 */
  watchFrontPerch = new Map<number, object>();
  /** 傷を負って聖堂へ退いている夜番（前線の並びから外して詰めるため。§44。保存しない。residents.ts）。 */
  watchFalling = new Set<number>();
  /** 夜に破れ目を塞いでいる途中の手間（壁ごとの秒。夜明けに空にする。保存しない。residents.ts）。 */
  watchPlug = new Map<number, number>();
  /** 住民がいま塞いでいる破れ目（住民 ID → 建物 ID。次の破れ目へ移ったら振り上げから打つため。保存しない）。 */
  plugFor = new Map<number, number>();
  /** 歩いて着けなかった破れ目（住民ごと・その夜だけ。夜明けに空にする。保存しない。residents.ts）。 */
  watchPlugSkip = new Map<number, Set<number>>();
  /** 司祭（住民 ID）が今日は弔いに行かない骨（手の届く所に立てない・近づけない・柵の向こう。夜明けに空にする。保存しない。residents.ts）。 */
  boneSkip = new Map<number, Set<number>>();
  /** 清めに出た司祭（住民 ID）が向かうと決めた骨（弔うか外すまで変えない。夜明けに空にする。保存しない。読み込み後は一番近い骨を選び直す。residents.ts）。 */
  boneAim = new Map<number, number>();
  /** 警鐘で聖堂へ移す子ども・老人。 */
  watchMove: { rid: number; to: number }[] = [];
  /** 警鐘で家から起きて破れ目へ駆けつけた大人と、一撃受けたか（集落ごと。一撃受けるか警鐘が止めば戻る。保存しない。watch.ts）。 */
  watchRoused = new Map<number, Map<number, boolean>>();
  /** 一撃受けて退いた起きた大人（その夜はもう起こさない。夜明けに空にする。保存しない。watch.ts）。 */
  watchSpent = new Set<number>();
  watchT = 0;
  /** 住民一人ずつ動かしている集落。 */
  detailed = new Set<number>();
  /** 聖都の区画（レイアウトから作る。保存しない。holywards.ts）と、住民を一人ずつ動かしている区画（holy.ts。保存しない）。 */
  holyWards: Wards | null = null;
  holyLive = new Set<number>();
  detailT = 0;
  fx: Fx[] = [];
  /** 膨れ屍が破れて広がった瘴気（設計書 §28）。hit は、もう感染の確率を引いた住民。保存しない。 */
  gas: { x: number; y: number; r: number; t: number; life: number; hit: number[] }[] = [];
  /** 火を放った騎手が駆け抜けた跡の火（設計書 §51）。触れると焼ける。保存しない。 */
  flames: { x: number; y: number; t: number; life: number; lit?: boolean }[] = [];
  /** 跡の火が次に主人公を焼くまでの秒と、騎士と住民を焼くまでの秒。保存しない。 */
  flameHurtT = 0;
  flameTickT = 0;
  /**
   * 倒した屍者の跡（骨と崩れた肉。設計書 §41）。見せるだけの物で、保存しない。
   * 次の日の clear（その日の時刻）までに片付けられて消える。昨夜どれだけ来たかが、朝の景色で分かる。
   */
  debris: { x: number; y: number; day: number; bone: boolean; clear: number }[] = [];
  /**
   * 揺れている聖堂の鐘（集落 ID → 鳴り始めてからの秒・鳴らし方（打つ数などは settlement.ts の RINGS）・揺れが収まってから揺らす次の鐘）。
   * 見せるだけの物で、保存しない（設計書 §41）。
   */
  bells = new Map<number, { t: number; ring: Places.Ring; next?: Places.Ring }>();
  /** 騎士が廃村の瓦礫を最後に掘った刻み（Residents.nowOf。掘る姿を描くため。保存しない）。 */
  npcDug = new Map<number, number>();
  sfx: SfxEvent[] = [];
  /** 音楽に知らせる人生の出来事（主人公とつながりのある人の弔い・主人公の死・継ぐ人として始まる時）。音の側が拾う。 */
  music: MusicCue[] = [];
  /** 画面に出す通知（UI が拾う）。 */
  toasts: string[] = [];
  /** 新しい記録（UI が拾う）。 */
  newLog: LogEntry[] = [];
  shake = 0;
  /** 揺れの向き（世界の角度。§44）。打った・打たれた向きへ画面が押される。null は向きのない揺れ。保存しない。 */
  shakeA: number | null = null;
  /** 向きを付けた揺れの、今の残りの強さ。後から向きのない揺れでこれより強く揺れたら、向きは捨てる。 */
  shakeAMax = 0;
  /** とどめの止め・揺れ・音を出した時（一振りで何体倒しても一度だけ。§44）。保存しない。 */
  finishAt = -1;
  /** ヒットストップ（主人公の一撃が当たった瞬間に、画面の進みを止める秒。§38）。描画側（main.ts）が使い、シミュレーションは止めない。保存しない。 */
  hitStop = 0;
  /** 主人公が死んでからの実時間の秒（死んだ瞬間の見せ方。deathmoment.ts）。main.ts が進める。保存しない（読み込み直すと、見せ方は初めからになる）。 */
  lifeOverT = 0;
  /** 主人公が最後にアンデッドを斬ってからの残り秒（夜の守り手が踏みとどまる。§44）。保存しない。 */
  heroFightT = 0;
  /** 主人公の一撃を当てている間だけ立つ（undead.ts の strikeByHero）。melee は手の武器。保存しない。 */
  heroStrike = false;
  /** 松明を持つ手の一撃を当てている間だけ立つ（主人公・住民・騎士。undead.ts の strikeByHero と residents.ts の strikeFoe）。保存しない。 */
  strikeFire = false;
  heroMelee = false;
  /** 主人公が最後にアンデッドを斬った所（離れた所で斬ってから持ち場へ来ても、踏みとどまらせないように）。保存しない。 */
  heroFightX = 0;
  heroFightY = 0;
  /** 引きずった跡・這った跡・倒れた所の血だまり（§45）。見せるだけの物で、保存しない。 */
  trails: import('./downed').Trail[] = [];
  /** 「後ろだ！」と叫んだ屍者（同じ者で何度も叫ばない。夜明けに空にする）と、次に叫べるまでの秒（§45）。保存しない。 */
  warned = new Set<number>();
  warnT = 0;
  /** 囲まれた主人公の所（近くの守り手が助けに入る。§45）。毎フレーム downed.ts が求める。保存しない。 */
  heroBeset: { x: number; y: number } | null = null;
  /** 倒れた者のそばで傷を縛っている住民（描く姿のため。§45）。保存しない。 */
  rescuers = new Set<number>();
  lightning = 0;
  /** 主人公が倒れた直後などの演出用。 */
  banner: { text: string; sub: string; t: number } | null = null;
  /** 休息による早送り中（夕方まで休む・家で朝まで籠もる。§26）。 */
  resting: false | 'dusk' | 'dawn' = false;
  /** 最近話した言葉（同じ言葉が続かないように。§15 の 4）。 */
  lineBag: string[] = [];
  /** 警鐘の叫びのシャッフルバッグ（言い方の種類ごと。同じ言い方が続かないように。保存しない。watch.ts）。 */
  alarmBag = new Map<string, number[]>();
  /**
   * 取り払われた建物のコピー（建て替えで外した柵、輪を広げて外した柵、片づけた畑、住み直した跡など）。これまでの早送りで、
   * 取り払われる前の年の景色に描く（past.ts）。主人公の一生より昔の物は捨てる。
   */
  gone: Building[] = [];
  /** その夜に破れ目を叫んだ集落（同じ夜の次の破れ目は「も」で言う。夜明けに空にする。保存しない。watch.ts）。 */
  watchNightCried = new Set<number>();
  /** 群れの来る方角に作った前線（集落 ID → 向き・波・押し返したか。§44）。保存しない。 */
  watchFront = new Map<number, import('./watch').Front>();
  /** 打って出ている一団（集落 ID → 先頭と、ついて行った者。§45）。保存しない。 */
  sorties = new Map<number, import('./sortie').Sortie>();
  /** 打って出ている者（守り手の前線の並びから外す。§45）。 */
  sortieOut = new Set<number>();
  /** 先頭に立てる者が輪の外にいるか（集落と先頭ごと。内から外へ出た時に打って出る。§45）。 */
  sortieSide = new Map<number, boolean>();
  /** その夜、主人公がそばで戦って踏みとどまらせた守り手（ついて行く確率が上がる。§45）。 */
  sortieRallied = new Set<number>();
  /** その夜に打って出た者と、先頭に立った者の名（柵の外で斃れたら記録に残す。§45）。 */
  sortieWent = new Map<number, { name: string; /** 先に立ったのが主人公なら、その時の主人公の住民 ID */ hero: number | null; day: number }>();
  /** 一番外に建っている柵の輪の半径（集落ごと。歩けるマスが変わるまで保持する。§45）。 */
  fenceMemo = new Map<number, { nav: number; lv: number }>();
  /** 柵の外の仲間（射手が守って射る。集落ごとにフレームに一度集める。§45）。 */
  alliesMemo = new Map<number, { frame: number; list: { x: number; y: number }[] }>();
  /** 夜に開いている門から主人公が離れていた秒（ついて来る者を待って閉める。§45）。 */
  gateLeft = new Map<number, number>();
  /** 集落ごとに、別働隊の方角を叫んだ波（§44。夜明けに消す）。 */
  watchFlankCried = new Map<number, Set<number>>();
  private bIndex = new Map<number, Building>();
  private rIndex = new Map<number, Resident>();
  private bBySid = new Map<number, Building[]>();
  private downedList: Resident[] | null = null;
  private travelers: Resident[] = [];
  private rBySid = new Map<number, Resident[]>();
  private farmBuildings: Building[] = [];
  private lightBuildings: Building[] = [];
  private wallStubs: Building[] = [];
  private bDirty = true;
  private rDirty = true;

  /** `world` は、起動の画面が段ごとに作り終えた同じシードの世界（なければここで作る）。 */
  constructor(seed: number, save?: SaveData, opts: GameOpts = {}, world?: World) {
    resetPathJobs(); // 前のゲームの求めかけの旅の経路を続けない
    this.world = world ?? new World(seed);
    const w = this.world.mods.winterDays;
    this.cal = makeCalendar([DAYS_PER_SEASON, DAYS_PER_SEASON, DAYS_PER_SEASON, w], this.world.history.yearsAgo);
    this.rng = new Rng(seed ^ 0x5bd1e995);
    this.noticeRng = new Rng(seed ^ 0x2c1b3c6d);
    this.explored = new Uint8Array(EXPLORE_W * EXPLORE_H);
    this.body = BodySys.createBody(this.world.vx, this.world.vy + 30);
    this.piles = this.world.piles.map((p) => p.iron ?? IRON_PER_PILE);
    this.cacheOpen = this.world.caches.map(() => false);
    this.siteState = this.world.sites.map(() => ({ wood: 0, stone: 0, guardDay: 0, lordDownDay: 0 }));
    // 新しい世界は setupNew の中で歩けるマスを作り終えている（一日目の朝の置き方に要る）。
    if (save) { this.load(save); this.navDirty = true; }
    else {
      this.setupNew(opts);
      this.killedAtDusk = this.stats.killed;
      this.deathsAtDusk = this.stats.deaths;
    }
    for (const u of this.undead) if (u.pack != null && u.pack >= this.packSeq) this.packSeq = u.pack + 1;
    Life.updateDetail(this, true);
    this.ready = true;
    if (!save && opts.birth === 'lottery') {
      // 画面のないツール：候補を待つ世界と同じ候補から、ランダムに一人を選ぶ（§26 A）。
      const c = Birth.pickByLot(Birth.firstCandidates(this), this.world.seed);
      if (c) Birth.beginAs(this, c);
      else Birth.beginWorld(this, 'farmer', !!opts.first);
    }
  }

  id(): number {
    return this.nextId++;
  }

  /** 乗り移っている住民 ID（いなければ -1）。 */
  get heroRid(): number {
    return this.body.rid ?? -1;
  }

  /** 新しい世界の、最初の一生を始める（§26 A）。 */
  private beginLife(opts: GameOpts): void {
    const birth = opts.birth ?? 'knight';
    if (birth === 'knight') {
      Birth.startKnight(this);
      return;
    }
    // ランダム（'lottery'）も、候補を待つ世界と同じ所（作り終えた後）で候補を作って選ぶ（constructor の終わり）。
    if (birth === 'choose' || birth === 'lottery') { Birth.prepareWorld(this, !!opts.first); return; }
    Birth.beginWorld(this, birth === 'legacy' ? 'farmer' : birth, !!opts.first);
  }

  // ---- 集落・建物・住民の引き方 ----

  /** 主人公の集落。 */
  get home(): Settlement {
    return this.settlements[this.homeSid];
  }

  settlement(id: number | null | undefined): Settlement | undefined {
    return id == null || id < 0 ? undefined : this.settlements[id];
  }

  /** 主人公の集落の聖堂。 */
  get chapel(): Building | undefined {
    return Places.chapelOf(this, this.home);
  }

  /** 主人公の集落の、生きている住民。 */
  get living(): Resident[] {
    return this.rOf(this.home);
  }

  // 建物の追加・削除・読み込み・昔の景色への差し替えで、集落別の一覧・畑・灯りの候補を一緒に更新する。
  private indexBuildings(): void {
    if (this.bDirty) {
      this.bBySid.clear();
      this.farmBuildings = [];
      this.lightBuildings = [];
      this.wallStubs = [];
      const isLine = isLine_;
      for (const b of this.buildings) {
        if (b.type === 'farm') this.farmBuildings.push(b);
        else if (b.type === 'wallstub') this.wallStubs.push(b);
        else if (!isLine(b.type)) this.lightBuildings.push(b);
        let l = this.bBySid.get(b.sid);
        if (!l) this.bBySid.set(b.sid, (l = []));
        l.push(b);
      }
      this.bDirty = false;
    }
  }

  /** 全集落の畑。建てかけや壊れた物も、建物の並び順で返す。 */
  farms(): readonly Building[] {
    this.indexBuildings();
    return this.farmBuildings;
  }

  /** 灯りを探す建物。畑、柵・門・石壁・垣、町の壁の残りを除き、元の順で返す。 */
  lightCandidates(): readonly Building[] {
    this.indexBuildings();
    return this.lightBuildings;
  }

  /** 灯りを遮る町の壁の残り。破損は灯りの更新時に調べる。 */
  lightWalls(): readonly Building[] {
    this.indexBuildings();
    return this.wallStubs;
  }

  /** 集落の建物。 */
  bOf(s: Settlement): Building[] {
    this.indexBuildings();
    return this.bBySid.get(s.id) ?? [];
  }

  /** 倒れた者だけを住民の並び順で調べる。救助中に作り直しても、走査中の一覧は変えない。 */
  get downedResidents(): readonly Resident[] {
    return this.downedList ??= this.residents.filter((r) => r.down);
  }

  setResidentDown(r: Resident, down: Resident['down']): void {
    r.down = down;
    this.downedList = null;
  }

  private indexResidents(): void {
    if (!this.rDirty) return;
    this.rBySid.clear();
    // 到着の処理で索引を作り直しても、旅人を順に動かしている途中の一覧は変えない。
    this.travelers = [];
    for (const r of this.residents) {
      if (!r.alive) continue;
      if (r.trip) { this.travelers.push(r); continue; }
      if (r.sid < 0) continue;
      let l = this.rBySid.get(r.sid);
      if (!l) this.rBySid.set(r.sid, (l = []));
      l.push(r);
    }
    this.rDirty = false;
  }

  /** 旅の途中の生きている住民。出発順ではなく、住民の並び順で返す。 */
  get traveling(): readonly Resident[] {
    this.indexResidents();
    return this.travelers;
  }

  /** 集落の、生きている住民（旅に出ている者を除く）。 */
  rOf(s: Settlement): Resident[] {
    this.indexResidents();
    return this.rBySid.get(s.id) ?? [];
  }

  /** 住民の集落が変わった・旅に出た・死んだ時に呼ぶ。 */
  residentsChanged(): void {
    this.rDirty = true;
  }

  /** 引き方の索引から住民を外す（試しに置いた生まれの候補を、置く前に戻す時。candidates.ts）。 */
  /** 前の世界から託された記録を受け取ったが、まだ手放していない（主人公を選ぶ前。records.arriveFromPast）。 */
  bequestHeld = false;

  /** 作り終えたか（世界の一日目の朝を、生まれを選んだ後に始めるかを見る。birth.beginAs）。 */
  ready = false;

  forgetResident(id: number): void {
    this.rIndex.delete(id);
    this.downedList = null;
    this.rDirty = true;
  }

  get night(): boolean {
    return isNight(this.cal, this.clock);
  }

  /** 記録に添える時間帯（「朝」「夕暮れ」）。数字の時刻は出さない（§33 の 28）。 */
  timeText(): string {
    return phaseName(this.cal, this.clock);
  }

  // ---- 新しい世界 ----

  private setupNew(opts: GameOpts): void {
    Places.setupWorld(this);
    this.beginLife(opts);
    Lore.reveal(this, 'start', true);
    const home = this.world.history.towns.find((t) => t.home);
    if (home) Lore.reveal(this, `town:${home.id}`, true);
    this.addLog(`この世界は、${this.world.traits.map((t) => TRAITS[t].name).join('であり、')}。`, 'info', true);
    // 歩けるマス（nav）は、世界を作った直後はまだ木も岩も建物も入っていない。獣と一日目の朝の様子（設計書 §6）の
    // 立てる場所を、動く時と同じマスで見るため、置く前に作っておく。
    Village.rebuildNav(this);
    this.navDirty = false;
    Wildlife.populate(this);
    Wx.init(this);
    this.applyWeather();
    Miasma.initAll(this);
    Miasma.placeBones(this);
    Funeral.updateBlight(this, false);
    if (this.navDirty) {
      Village.rebuildNav(this);
      this.navDirty = false;
    }
    Records.arriveFromPast(this);
    // 生まれの候補を待つ世界は、選んだ後に一日目の朝を始める（birth.beginAs。主人公の家族は選んだ時に置かれる）。
    if (Hero.heroOf(this)) this.openFirstDay();
  }

  /** 世界の一日目の朝：主人公の集落の知らせと、住民の朝の様子（設計書 §6）。主人公を置いた後に一度だけ呼ぶ。 */
  openFirstDay(): void {
    const hs = this.settlement(Hero.heroOf(this)?.sid ?? this.homeSid);
    if (hs === this.settlements[0]) this.addLog(`聖堂の鐘が鳴る。${hs.name}の生き残りは${this.rOf(hs).length}人。日が沈むまでに備えを。`, 'info', true);
    else if (hs) this.addLog(`${hs.name}の朝。昨夜、${this.settlements[0].name}が落ちたという。`, 'info', true);
    Residents.openingScene(this);
  }

  makeResident(sid: number, sex: 'm' | 'f', age: number, job: Job, origin: Resident['origin'], x: number, y: number, name?: string, rng: Rng = this.rng): Resident {
    const used = new Set(this.residents.filter((r) => r.alive).map((r) => r.name));
    const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((n) => !used.has(n));
    const r: Resident = {
      id: this.id(),
      sid,
      name: name ?? rng.pick(pool.length ? pool : sex === 'm' ? MALE_NAMES : FEMALE_NAMES),
      house: '',
      sex,
      age,
      job: age < 15 ? 'none' : job,
      look: {
        sex,
        age: age < 15 ? 'child' : 'adult',
        job: age < 15 ? 'none' : job,
        hair: rng.int(0, LOOK_COUNTS.hair - 1),
        skin: rng.int(0, LOOK_COUNTS.skin - 1),
        cloth: rng.int(0, LOOK_COUNTS.cloth - 1),
      },
      x, y, heading: Math.PI / 2, moving: false, anim: 0,
      hp: 100, satiety: 80, energy: 90,
      homeId: null, spouseId: null, parents: [null, null], children: [],
      alive: true, origin, record: [], inside: null,
      state: 'idle', task: null, path: [], carrying: null,
      cooldown: 0, attackT: 0, hurtT: 0,
      sayText: null, sayT: 0, thinkT: rng.range(0, 2), lastAte: 0, bornDay: this.clock.day - Math.round(age * AGE_DAYS),
    };
    // 家の名（§32）。子は生まれた所で親の家の名に置き換える。
    r.house = Kin.newHouse(this, r);
    // 年齢と務めの分だけ、技が身についている（§26 E）。
    Skills.seedFromLife(r);
    this.residents.push(r);
    this.rIndex.set(r.id, r);
    this.rDirty = true;
    return r;
  }

  /** 集落の性格に合う家の型をランダムに選ぶ（置き場所を探す前に決め、その型の敷地で探す）。 */
  houseVariant(s: Settlement): number {
    return this.rng.pick(KIND_HOUSES[s.kind] ?? [0, 1, 2, 3]);
  }

  /** variant を省くと、家は houseVariant で選ぶ。 */
  addBuilding(s: Settlement, type: BuildingType, x: number, y: number, rot: number, done: boolean, ring?: number, variant?: number): Building {
    const def = BUILD_DEFS[type];
    const v = variant ?? (type === 'house' ? this.houseVariant(s) : 0);
    const { w, d } = lotOf(type, v);
    const b: Building = {
      id: this.id(), sid: s.id, type, x, y, rot, w, d, variant: v,
      hp: def.maxHp, maxHp: def.maxHp, progress: done ? 1 : 0, supplied: done, broken: false,
      ring, occupants: [], doorX: x, doorY: y,
    };
    if (type === 'farm') b.growth = 0;
    placeDoor(b);
    this.buildings.push(b);
    this.bIndex.set(b.id, b);
    this.bDirty = true;
    this.navDirty = true;
    this.flowDirty = true;
    return b;
  }

  /**
   * 描く間だけ、建物の一覧を差し替える（これまでの早送りで昔の集落を描く。past.ts）。前の一覧を返す。ゲームを進める前に必ず戻す。
   * 差し替えるのは一覧（bOf も）だけで、番号で引く building(id) はいまの建物を返す（描く物は一覧から読む）。
   */
  swapBuildings(list: Building[]): Building[] {
    const old = this.buildings;
    this.buildings = list;
    this.bDirty = true;
    return old;
  }

  removeBuilding(b: Building): void {
    this.buildings = this.buildings.filter((o) => o !== b);
    // 世界の一日目より後に、建ち上がっていた物を取り払った時だけ、昔の景色のために残す。
    // 冬の付け柵は毎年の春に取り払う物なので残さない（昔の景色の記録を、毎年の付け柵で押し出さない）。落ちた町の跡も、昔の集落の物ではないので残さない。
    if (b.progress >= 1 && this.clock.day > 1 && !b.winter && !isRemnant(b.type)) {
      const day = this.clock.day;
      this.gone = this.gone.filter((o) => o.goneDay! > day - GONE_KEEP_YEARS * AGE_DAYS);
      this.gone.push({ ...b, occupants: [], goneDay: day });
      if (this.gone.length > GONE_MAX) this.gone.splice(0, this.gone.length - GONE_MAX);
    }
    // 崩れた町の壁が夜明けに消える時は、既に破壊を記録している。残骸の撤去には数えない。
    if (import.meta.env?.DEV && this.onCapture && isRemnant(b.type) && !b.broken && this.bIndex.get(b.id) === b) {
      this.onCapture({ type: 'remnantCleared', target: b.id, sid: b.sid, kind: b.type, x: b.x, y: b.y, abstract: !this.detailed.has(b.sid) });
    }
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
    const sg = lineOf(s, lv)[i];
    return { x: s.x + Math.cos(sg.a) * sg.r, y: s.y + Math.sin(sg.a) * sg.r, rot: sg.rot };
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

  /** 集落の出来事を記す。主人公が近くにいる集落はできごとに出し、遠くの集落は年代記にだけ残す。 */
  report(s: Settlement | undefined, text: string, kind: LogEntry['kind'] = 'info', chronicle = false): void {
    if (!s || this.detailed.has(s.id) || s.id === this.homeSid) this.addLog(text, kind, chronicle);
    else if (chronicle) this.addChronicle(text, kind);
  }

  /** その年の名前の候補を残す（§27）。rank が小さいほど大きな出来事（1 陥落・2 祭壇・3 開く・4 騎士・5 一夜の死者）。 */
  markYear(rank: number, text: string, day = this.clock.day): void {
    this.yearMarks.push({ day, rank, text });
  }

  /** 自分の集落で死んだ人の数。 */
  private ownDead(): number {
    let n = 0;
    for (const r of this.residents) if (!r.alive && (r.sid === this.homeSid || r.restSid === this.homeSid)) n++;
    return n;
  }

  note(r: Resident, text: string): void {
    const n: LifeNote = { day: this.clock.day, text, age: Math.floor(r.age) };
    r.record.push(n);
    if (r.record.length > 60) r.record.splice(1, 1);
  }

  /** 打った・打たれた向き a（世界の角度）へ、強さ amount で画面を押す（§44）。 */
  kick(amount: number, a: number): void {
    // 今の揺れより弱い一撃は、向きを付けない（強い揺れを弱い一撃の向きへ押さない）。
    if (amount >= this.shake) { this.shakeA = a; this.shakeAMax = amount; }
    this.shake = Math.max(this.shake, amount);
  }

  /** 疫病の塊の山が最後に呻いた、呻く間の番号（同じ間に二度呻かない。セーブしない）。 */
  heapGroan = -1;
  /** 起きる前の見捨てられた町の鐘の台が、前に鳴った間の番号（同じ間に二度鳴らさない）。保存しない。 */
  bellToll = -1;
  /** 起きる前のあふれた骨の山が、前に崩れ動いた間の番号（同じ間に二度鳴らさない）。保存しない。 */
  boneRattle = -1;

  play(name: SfxName, x: number | null = null, y: number | null = null, volume?: number, delay?: number): void {
    if (this.flowing) return;
    // 休む間は世界の音を黙らせ、夕方の鐘だけ鳴らす。休む間にも開ける Esc のメニューと Tab の手帳の音は、画面の側が世界を通さずに鳴らす（main.ts の uiSound）。
    if (this.resting && name !== 'bell_dusk') return;
    if (x != null && y != null && dist(x, y, this.body.x, this.body.y) > 900) return;
    this.sfx.push({ name, x, y, volume, delay });
  }

  addFx(f: Omit<Fx, 't'>): void {
    if (this.resting || this.flowing) return;
    if (dist(f.x, f.y, this.body.x, this.body.y) > 900) return;
    this.fx.push({ ...f, t: 0 });
  }

  /**
   * 打たれた体から血が散る（§44）。x・y・z は体を描く所と血の出る高さ、surface は血の落ちる面の高さ（Watch.heroBleed・bleedOf）。
   * 向き（angle。awayFrom で求める）が分かればその先へ飛び、パーティクルのいくつかは地面に落ちて少し残る（foot。なければ x・y）。台の上に落ちた血は、地面には残さない。
   */
  addBlood(x: number, y: number, z: number, life: number, angle?: number, surface = 0, foot?: { x: number; y: number }, perch?: { bid: number; z: number; body: number }): void {
    this.addFx({ kind: 'blood', x, y, z, fall: z - surface, life, angle, perch });
    if (angle != null && surface <= 0) this.addFx({ kind: 'stain', x: foot?.x ?? x, y: foot?.y ?? y, z: 0, life: 3.5, angle });
  }

  spawnUndead(kind: UndeadKind, x: number, y: number, siteId: number): Undead {
    return UndeadSys.spawn(this, kind, x, y, siteId);
  }

  // ---- 進行 ----

  /** 1 tick 進める。dt は秒。 */
  update(dt: number, input: BodySys.BodyInput | null): void {
    const tm = this.timing;
    tm?.begin();
    this.frame++;
    this.pathBudget = Residents.PATH_BUDGET * Math.max(1, Math.round(dt * 60)); // フレームの長さに比べる（時を流す間の長いフレーム）
    // 灯りの一覧は、描画だけでなく死霊の弱まりなど決まりも見るので、画面のない sim・テストでも少しずつ作り直す（毎フレームだと重い）。
    if ((this.lightT += dt) >= LIGHT_REFRESH) { this.lightT = 0; nextLightFrame(this, true); }
    const wasNight = this.night;
    const prevDay = this.clock.day;
    this.clock.t += dt;
    const total = dayLen(this.cal, this.clock.day) + nightLen(this.cal, this.clock.day);
    if (this.clock.t >= total) {
      this.clock.t -= total;
      this.clock.day++;
    }
    tm?.mark('灯りの一覧');
    // 川の様子を変えるのはフレームの終わり（RIVER_STAGE）なので、フレームの初めには進めない。
    // フレームの初めに夜明け・夕暮れ・夜明けの残りの仕事のどれかを済ませたら、そのフレームでは川を変えない（1 フレームに二つ重ねない）。
    let busy = true;
    if (this.clock.day !== prevDay) { this.onDawn(); tm?.mark('夜明け'); }
    else if (!wasNight && this.night) { this.onDusk(); tm?.mark('夕暮れ'); }
    else if (this.dawnStage > 0 && this.dawnStage !== RIVER_STAGE) { this.dawnRest(); tm?.mark('夜明け'); }
    else busy = false;

    this.detailT -= dt;
    if (this.detailT <= 0) {
      this.detailT = 0.5;
      Life.updateDetail(this, false);
      tm?.mark('詳しさの切り替え');
    }

    if (this.navDirty) {
      Village.rebuildNav(this, 'buildings');
      this.navDirty = false;
      this.flowDirty = true;
      tm?.mark('歩行格子');
    }
    this.flowTimer -= dt;
    if (this.flowDirty && this.flowTimer <= 0) {
      UndeadSys.computeFlows(this);
      this.flowDirty = false;
      this.flowTimer = 0.8;
    }
    UndeadSys.stepFlows(this);
    tm?.mark('流れ場');

    Gate.update(this, dt);
    Watch.update(this, dt);
    Sortie.update(this, dt);
    tm?.mark('門・見張り');
    BodySys.update(this, dt, input);
    Hero.update(this, dt);
    tm?.mark('主人公');
    Funeral.update(this);
    Npc.update(this, dt);
    Expedition.update(this);
    Miasma.updatePyres(this, dt);
    tm?.mark('弔い・騎士・遠征');
    Village.update(this, dt);
    tm?.mark('集落');
    Residents.update(this, dt);
    Holy.update(this, dt);
    Residents.landShots(this, dt);
    Downed.update(this, dt);
    Hands.update(this, dt);
    tm?.mark('住民');
    Travel.update(this, dt);
    tm?.mark('旅人');
    Life.update(this, dt);
    tm?.mark('遠くの集落');
    Werewolf.update(this, dt);
    Wander.update(this, dt);
    UndeadSys.update(this, dt);
    UndeadSys.updateGas(this, dt);
    UndeadSys.updateFlames(this, dt);
    tm?.mark('アンデッド');
    Wildlife.update(this, dt);
    Notice.update(this, dt);
    this.updateExplored();
    Lore.update(this, dt);
    Tips.update(this, dt);
    this.jobT -= dt;
    if (this.jobT <= 0) { this.jobT = 1; Jobs.ringBells(this); Events.daily(this); }

    for (const f of this.fx) f.t += dt;
    if (this.bells.size) Places.stepBells(this, dt);
    this.fx = this.fx.filter((f) => f.t < f.life);
    // 向きのない揺れで向きを付けた時より強く揺れたら、その向きは捨てる（揺れが引いた後に古い向きが戻らないように）。
    if (this.shakeA != null && this.shake > this.shakeAMax + 1e-6) this.shakeA = null;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.shakeAMax = Math.max(0, this.shakeAMax - dt * 3); // 向きを付けた揺れの残り（同じ速さで引く）
    if (this.shake === 0) this.shakeA = null;

    if (this.heroFightT > 0) this.heroFightT -= dt;
    this.lightning = Math.max(0, this.lightning - dt * 2.5);
    Wx.update(this, dt);
    const storm = Wx.amount(this, 'storm');
    if (storm > 0.3 && this.rng.chance((dt / 14) * storm)) {
      this.lightning = 1;
      this.play('thunder');
    }
    if (this.banner) {
      // 帯は実時間で出す（主人公が死んだ瞬間に世界を遅くしても、「〇〇は死んだ」を振り返りより前に読めるように）。main.ts が scale 倍の dt で呼ぶのを前提にする。
      this.banner.t += dt / DeathMoment.now(this).scale;
      if (this.banner.t > 5) this.banner = null;
    }
    // 川の様子は、フレームの初めでなく終わりに変える。変えると陸のつながりを初めから数え直すことになり（nav.ts の countLand）、
    // フレームの初めに変えると、同じフレームの住民がすぐに数え直させて、川を変える仕事と数え直しが1 フレームに重なるため。
    if (!busy && this.dawnStage === RIVER_STAGE) this.dawnRest();
    else if (!busy && this.riverDue) this.applyWeather();
    this.pathBudget = Infinity;
    tm?.mark('そのほか');
  }

  private onDusk(): void {
    this.duskDead = this.ownDead();
    Places.ringBell(this, this.home, 'dusk');
    UndeadSys.beginNight(this);
    Jobs.keepVigil(this);
    Funeral.onDusk(this, (r, cause) => Residents.die(this, r, cause, true));
    Gate.onDusk(this);
    Village.kindleIfDue(this); // 夜を飛ばす時（passNight）も、篝火に薪をくべる
    Residents.onDusk(this);
    Travel.onDusk(this);
    Npc.onDusk(this);
    Hero.onDusk(this);
  }

  /** 夜明けの仕事の残りを一つ進める。 */
  private dawnRest(): void {
    if (this.dawnStage === 4) Growth.onDawn(this);
    else if (this.dawnStage === RIVER_STAGE) this.applyWeather();
    // 川を変えた後の数え直しは、獣を増やすフレームと分ける（どちらも重い）。変わっていなければ何もしない。
    else if (this.dawnStage === 2) landParts(this.world);
    // 獣は川を変えた後に置く（凍った川の上に置いた獣が、解けた水の中に取り残されないように）。
    else if (this.dawnStage === 1) Wildlife.populate(this);
    this.dawnStage--;
  }

  private onDawn(): void {
    // 前の夜明けの仕事が残っていれば（フレームを挟まずに夜明けが続いた時など）、先に済ませる。
    while (this.dawnStage > 0) this.dawnRest();
    Wx.turnSeason(this); // 夜明けの仕事が、新しい季節の天気の予定を読むように
    Places.ringBell(this, this.home, 'dawn');
    // 前の日より古い屍者の跡は、もう片付いている（§41）。
    if (this.debris.length) this.debris = this.debris.filter((d) => d.day >= this.clock.day - 1);
    const tm = this.timing;
    const lost = UndeadSys.endNight(this);
    tm?.mark('夜明け：夜の終わり');
    // 人狼は人へ戻り、その場に倒れて眠る（設計書 §28）。
    Werewolf.onDawn(this);
    this.addChronicle(`夜が明けた。${this.clock.day}日目の朝。${lost}`, 'good');
    // 自分の集落で、一夜に三人以上が死んだ：その年の名前の候補（§27）。
    const own = this.settlement(this.homeSid);
    const known = this.duskDead >= 0, n = known ? this.ownDead() - this.duskDead : 0;
    if (own && n >= 3) this.markYear(5, `${own.name}で、一夜に${kanjiNum(n)}人が死んだ`, this.clock.day - 1);
    this.duskDead = -1;
    Oath.onDawn(this);
    Npc.onDawn(this);
    Npc.abstractAssault(this);
    Npc.watchAssault(this);
    Npc.ritual(this);
    Npc.armKnights(this);
    Npc.haulIron(this);
    tm?.mark('夜明け：騎士');
    Village.onDawn(this);
    Fallen.onDawn(this);
    Gate.onDawn(this);
    Watch.onDawn(this);
    Sortie.onDawn(this);
    this.boneSkip.clear();
    this.boneAim.clear();
    Residents.onDawn(this);
    Holy.onDawn(this);
    Downed.onDawn(this);
    tm?.mark('夜明け：集落・住民');
    Travel.onDawn(this);
    tm?.mark('夜明け：旅人');
    if (seasonStart(this.cal, this.clock.day)) {
      // 季節の変わり目。年は春に変わり、人は一つ年を取る（§33 の 3）。
      if (yearStart(this.cal, this.clock.day)) Residents.ageUp(this);
      const s = seasonOf(this.cal, this.clock.day);
      const name = ['春', '夏', '秋', '冬'][s];
      if (import.meta.env?.DEV) this.onCapture?.({ type: 'season', kind: name, x: this.body.x, y: this.body.y });
      const msg = ['土が緩む。', '夜が短い。', '刈り入れの時だ。', '畑は凍り、夜が長くなる。'][s];
      this.addLog(`${yearStart(this.cal, this.clock.day) ? `${eraText(eraOf(this.cal, this.clock.day))}、` : ''}${name}が来た。${msg}`, 'info', true);
      // 老いが来る人と、最期の季節（§33 の 18）。
      Residents.seasonTurn(this);
    }
    Residents.lastDays(this);
    Life.onDawn(this);
    tm?.mark('夜明け：遠くの集落');
    Travel.peddle(this);
    Skills.daily(this);
    Wx.onDawn(this, known ? n : null);
    Funeral.onDawn(this);
    Events.onDawn(this);
    Events.heroDawn(this);
    // 薬草のない集落の感染者：住民は外の小屋へ移せと求める。主人公の家族なら、主人公が決める（§26 K）。
    for (const r of Events.demands(this)) if (!this.pendingHide.includes(r.id)) this.pendingHide.push(r.id);
    tm?.mark('夜明け：弔い・出来事');
    Records.onDawn(this, (rec) => Travel.spawnLegacy(this, rec));
    // 木の伐採と育ち、川の様子、獣を増やすのは、続くフレームで一つずつ（dawnStage）。
    this.dawnStage = 4;
  }

  /** 天候と季節を、歩み・川に効かせる（設計書 §19）。 */
  applyWeather(): void {
    const s = seasonOf(this.cal, this.clock.day);
    this.riverDue = false;
    this.world.snowMul = 1 - 0.15 * Wx.amount(this, 'snow');
    // 冬の初めの数日は岸の縁だけが凍り、そのあと全部が凍る。夏は水が引く（雨が続いた後は増水が勝つ。§49）。設計書 §48「季節」。
    const icing = s === 3 && seasonDay(this.cal, this.clock.day) < Math.max(1, Math.round(this.cal.plan[3] * ICING_SHARE));
    const mode = s === 3 ? (icing ? 'icing' : 'frozen') : s === 0 || this.wx.swollen ? 'flood' : s === 1 ? 'low' : 'normal';
    const was = this.world.riverMode;
    if (this.world.setRiverMode(mode)) {
      // 歩行グリッドは setRiverMode が水のマスだけ直すので、作り直さない（作り直した時と同じ。tests/rules/weather.test.ts）。
      // 建物・柵・門のマス（持ち主のあるマス）は、作り直しても同じ値になるので書き換えない。持ち主の値が古い時（壊れた柵など）は、
      // 壊した側が navDirty を立てていて、どのみち作り直す。
      this.flowDirty = true;
      // 解けた川の上にいた者を岸へ。
      BodySys.unstick(this);
      // 全部が凍ったら建て切れなかった付け柵をやめ、解けたら付け柵を取り払う（大工のいない集落も）。
      for (const st of this.settlements) Village.tidyIceFences(this, st);
      if (mode === 'frozen') this.addLog('川が凍った。氷の上なら、どこでも渡れる。死者も渡ってくる。', 'info', true);
      else if (mode === 'icing') this.addLog('川が岸から凍り始めた。真ん中はまだ流れていて、渡れない。', 'info');
      else if (mode === 'flood') this.addLog(s === 0 ? '雪解けの水で川が増した。浅瀬は渡れない。橋を探せ。' : '雨が続いて川が増した。浅瀬は渡れない。', 'info');
      else if (mode === 'low') this.addLog(was === 'flood' ? '川の水が引いた。浅瀬がまた渡れる。' : '日照りで川の水が引いた。州が広がり、浅い所を歩ける。', 'info');
      else this.addLog(was === 'low' ? '川の水かさが戻った。' : '川の水が引いた。浅瀬がまた渡れる。', 'info');
    }
  }

  private updateExplored(): void {
    const k = this.body;
    const cx = Math.floor(k.x / EXPLORE_CELL), cy = Math.floor(k.y / EXPLORE_CELL);
    // 主人公が同じマスにいる間は、塗る所も同じ（塗るのは 1 だけなので、塗り直さなくてよい）。
    // マスは x と y を別に記録する（一つの番号にまとめると、グリッドの外にはみ出たマスが中のマスと同じ番号になる）。
    if (cx === this.exploredX && cy === this.exploredY) return;
    this.exploredX = cx;
    this.exploredY = cy;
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

  /**
   * 住民が全員死んだ集落は陥落する。すべての集落が落ちても世界は終わらない（§30）。
   * 最後の集落が落ちた日を記録し、大きな知らせを出して、そのまま続ける。
   */
  checkFall(s?: Settlement, captureAbstract?: boolean): void {
    // 聖都は落ちない（いまの段階）。主人公が身を寄せられる所でもまだないので、すべて落ちたかには数えない（§34・§56）。
    if (s && !s.fallen && !s.holy && this.rOf(s).length === 0) Places.fall(this, s, captureAbstract);
    if (this.emptySince != null) return;
    if (this.settlements.every((o) => o.fallen || o.holy) && !this.residents.some((r) => r.alive && r.trip?.kind === 'pioneer')) {
      this.emptySince = this.clock.day;
      this.addLog('聖都を残して、集落はすべて落ちた。この辺りに、灯はもうない。', 'death', true);
      // 主人公の死の知らせは上書きしない（振り返りの前に、自分の死を見せる）。
      if (!this.lifeOver) this.banner = { text: '聖都を残して、集落はすべて落ちた', sub: 'それでも世界は続く。', t: 0 };
    }
  }

  /** 生き残りの集落が一つもないか。 */
  get empty(): boolean {
    return this.emptySince != null;
  }

  /**
   * 次の夜明けまで時を進める（遠くから流れ着いた誰かが、朝に着くため。§30）。
   * 夜の間の暮らしは進めず、夕暮れと夜明けの切り替わりだけを走らせる。
   */
  passNight(): void {
    // 負荷の記録の区切りを、ここから測り直す（update を通らないので）。
    this.timing?.begin();
    // 天気は時計と一緒に進める（夕暮れの仕事が、夕暮れの時の天気と夜の予定を見るように）。
    if (!this.night) {
      Wx.skip(this, dayLen(this.cal, this.clock.day) - this.clock.t);
      this.clock.t = dayLen(this.cal, this.clock.day);
      this.onDusk();
      this.timing?.mark('夕暮れ');
    }
    Wx.skip(this, dayLen(this.cal, this.clock.day) + nightLen(this.cal, this.clock.day) - this.clock.t);
    this.clock.t = 0;
    this.clock.day++;
    this.onDawn();
  }

  nearestStore(s: Settlement, x: number, y: number): Building | undefined {
    let best: Building | undefined, bd = 1e9;
    for (const b of this.bOf(s)) {
      if (!isStore(b) || b.progress < 1 || b.broken) continue;
      const d = dist(x, y, b.doorX, b.doorY);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---- 保存 ----

  save(): SaveData {
    // 高い所の上の主人公は、登り口に下ろして残す（住民と同じ）。
    const hp = Watch.heroAloft(this);
    // 残量を拾う時に、生え直した木の育ちと姿も物の番号順に残す。
    // 建物や柵の輪に覆われて片付けた若木（growth.ts が hidden を立てる）は、片付けたままにする。
    const props = new Array<number>(this.world.props.length);
    const regrown: SaveData['regrown'] = [];
    for (let i = 0; i < props.length; i++) {
      const p = this.world.props[i];
      props[i] = p.amount;
      if (p.kind === 'tree' && p.grow != null) regrown.push([i, p.grow, p.variant, p.hidden ? 1 : 0]);
    }
    return {
      version: SAVE_VERSION,
      seed: this.world.seed,
      clock: { ...this.clock },
      rng: this.rng.state,
      nextId: this.nextId,
      props,
      regrown,
      settlements: this.settlements,
      homeSid: this.homeSid,
      buildings: this.buildings,
      gone: this.gone,
      // 高い所の上に立つ者は、建物の上（歩けないマス）にいるので、登り口に下ろして残す（高い所の記録は残さない）。
      residents: this.watchPerch.size ? this.residents.map((r) => { const e = this.watchPerch.get(r.id); return e ? { ...r, x: e.at.x, y: e.at.y } : r; }) : this.residents,
      npcs: this.npcs,
      undead: this.undead,
      animals: this.animals,
      body: hp ? { ...this.body, x: hp.at.x, y: hp.at.y } : this.body,
      log: this.log.slice(-80),
      chronicle: this.chronicle,
      wx: this.wx,
      dawnStage: this.dawnStage,
      explored: encodeBits(this.explored),
      sites: this.world.sites.slice(0, this.world.genSiteCount).map((s) => s.purified),
      extraSites: this.world.sites.slice(this.world.genSiteCount),
      extraPiles: this.world.piles.slice(this.world.genPileCount),
      extraCaches: this.world.caches.slice(this.world.genCacheCount),
      emptySince: this.emptySince,
      stats: this.stats,
      piles: this.piles,
      opened: this.cacheOpen.flatMap((o, i) => (o ? [i] : [])),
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
      campNight: this.campNight,
      abstractT: this.abstractT,
      killedAtDusk: this.killedAtDusk,
      deathsAtDusk: this.deathsAtDusk,
      scorches: this.world.scorches,
      riverMode: this.world.riverMode,
      incoming: this.incoming,
      fallSeen: this.fallSeen,
      tipsSeen: this.tipsSeen,
      tipsPending: this.tipsPending,
      lifeOver: this.lifeOver,
      life: this.life,
      yearMarks: this.yearMarks,
      wolfFree: this.wolfFree,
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
    for (const [i, grow, variant, hidden] of s.regrown) {
      const p = this.world.props[i];
      if (!p) continue;
      p.kind = 'tree';
      p.grow = grow;
      p.variant = variant;
      if (hidden) p.hidden = true;
    }
    for (const st of s.extraSites) this.world.sites.push(st);
    for (const p of s.extraPiles) this.world.piles.push(p);
    for (const c of s.extraCaches) { this.world.caches.push(c); this.cacheOpen.push(false); }
    s.sites.forEach((p, i) => { if (this.world.sites[i]) this.world.sites[i].purified = p; });
    this.settlements = s.settlements;
    this.homeSid = s.homeSid;
    // 後から変わった地面（集落の誕生と陥落）を描き直す。
    for (const st of this.settlements) {
      // 聖都の地面は世界を作る時に塗る。
      if (st.holy) continue;
      this.world.openSettlement(st.x, st.y, reachR(st) + 30);
      if (st.fallen) this.world.burnSettlement(st.x, st.y);
    }
    this.world.groundDirty.length = 0;
    this.world.rebuildBaseNav();
    this.buildings = s.buildings;
    this.gone = s.gone;
    this.residents = s.residents;
    this.downedList = null;
    this.npcs = s.npcs;
    for (const b of this.buildings) this.bIndex.set(b.id, b);
    for (const r of this.residents) this.rIndex.set(r.id, r);
    this.bDirty = this.rDirty = true;
    this.undead = s.undead;
    this.animals = s.animals;
    this.body = s.body;
    this.log = s.log;
    this.chronicle = s.chronicle;
    this.wx = s.wx;
    this.dawnStage = s.dawnStage;
    decodeBits(s.explored, this.explored);
    this.emptySince = s.emptySince;
    this.stats = s.stats;
    this.piles = s.piles;
    for (const i of s.opened) if (i < this.cacheOpen.length) this.cacheOpen[i] = true;
    this.drops = s.drops;
    this.siteState = s.siteState;
    this.nextFoundDay = s.nextFoundDay;
    this.loreSeen = s.loreSeen;
    this.sighted = s.sighted;
    this.townBag = s.townBag;
    // 浄化した崩れた大橋は渡れるまま。
    const bb = this.world.brokenBridge;
    if (bb && this.world.sites[bb.siteId]?.purified) this.world.repairBridge();
    this.corpses = s.corpses;
    this.remains = s.remains;
    this.deeds = s.deeds;
    this.extraLore = s.extraLore;
    this.missingRest = s.missingRest;
    this.campNight = s.campNight;
    this.abstractT = s.abstractT;
    this.killedAtDusk = s.killedAtDusk;
    this.deathsAtDusk = s.deathsAtDusk;
    this.incoming = s.incoming;
    this.fallSeen = s.fallSeen;
    this.yearMarks = s.yearMarks;
    this.tipsSeen = s.tipsSeen as Tips.TipId[];
    this.tipsPending = s.tipsPending as Tips.TipId[];
    this.world.scorches = s.scorches;
    this.body.corpse = null;
    for (const c of this.corpses) if (c.carrier != null) c.carrier = undefined;
    this.world.riverMode = s.riverMode;
    this.world.snowMul = 1 - 0.15 * Wx.amount(this, 'snow');
    // 雨のたまり具合で川を変える前に保存されていても、最初のフレームの終わりで合わせる。
    this.riverDue = true;
    this.world.rebuildBaseNav();
    Funeral.updateBlight(this, false);
    this.world.groundDirty.length = 0;
    this.lifeOver = s.lifeOver;
    this.life = s.life;
    this.wolfFree = s.wolfFree;
    // 獣の姿のまま閉じられた：人へ戻して始める（設計書 §28）。
    Werewolf.onLoad(this);
    // 家に籠もったまま閉じられた：外に出して始める。
    if (this.body.inside != null) Hero.unshelter(this);
  }

  /** 自動保存の書き込みを後に回す時も、世界の参照を残さず一時点の記録にする。 */
  prepareSaveParts(): string[] | undefined {
    if (!this.life.lives.length) return;
    try {
      // 一つの項目で JSON.stringify の高速経路を外れても、大きな配列まで巻き込まない。
      // 各値の変換は同じタスクで終え、書き込みを待つ間に別の時点の状態が混ざるのを防ぐ。
      const parts = ['{'];
      const save = this.save();
      for (const [key, value] of Object.entries(save)) {
        if (key === 'residents') {
          // 人数に比例して大きな文字列を作ると、変換時と Worker への受け渡し時に負荷が集中する。
          // 同じタスク内で小分けにし、外側の [] は全員分で一組だけ残す。
          const batch = 128;
          if (parts.length > 1) parts.push(',');
          parts.push(JSON.stringify(key), ':[');
          for (let i = 0; i < save.residents.length; i += batch) {
            if (i) parts.push(',');
            parts.push(JSON.stringify(save.residents.slice(i, i + batch)).slice(1, -1));
          }
          parts.push(']');
          continue;
        }
        const json = JSON.stringify(value);
        if (json === undefined) continue;
        if (parts.length > 1) parts.push(',');
        parts.push(JSON.stringify(key), ':', json);
      }
      parts.push('}');
      return parts;
    } catch {
      return;
    }
  }

  prepareSave(): string | undefined {
    return this.prepareSaveParts()?.join('');
  }

  persist(snapshot?: string | { parts: string[]; key: number }): void {
    // 生まれの候補を待っている間（主人公がまだいない）は残さない。読み込むと、主人公のいない世界で遊び始めてしまう。
    if (!this.life.lives.length) return;
    this.persists++;
    try {
      const data = snapshot ?? this.prepareSave();
      if (data === undefined) return;
      writeSave(data);
      // 前の世界から託された記録は、この世界を初めて残した時に手放す（records.arriveFromPast）。
      if (this.bequestHeld) { localStorage.removeItem(RECORDS_KEY); this.bequestHeld = false; }
    } catch {
      /* 保存できない環境では何もしない */
    }
  }
}

// 非同期の書き込みが確定したら番号だけを公表する。番号を残せなければ従来の方法で保存する。
function writeSave(data: string | { parts: string[]; key: number }): void {
  if (typeof data !== 'string') {
    try {
      localStorage.setItem(AUTOSAVE_KEY, String(data.key));
      return;
    } catch {
      data = data.parts.join('');
    }
  }
  localStorage.setItem(SAVE_KEY, data);
  localStorage.removeItem(AUTOSAVE_KEY);
}

function encodeBits(a: Uint8Array): string {
  // 6 マスで ASCII 1 文字（48〜111）。1 文字ずつ連結せず、まとめて文字列にする。
  const bytes = new Uint8Array(Math.ceil(a.length / 6));
  for (let i = 0; i < a.length; i += 6) {
    let v = 0;
    for (let j = 0; j < 6; j++) if (a[i + j]) v |= 1 << j;
    bytes[i / 6] = 48 + v;
  }
  return new TextDecoder().decode(bytes);
}
function decodeBits(s: string, out: Uint8Array): void {
  for (let i = 0; i < s.length; i++) {
    const v = s.charCodeAt(i) - 48;
    for (let j = 0; j < 6; j++) if (i * 6 + j < out.length) out[i * 6 + j] = (v >> j) & 1;
  }
}

/**
 * セーブデータをロードする。バージョンが違うセーブデータは読まずに捨てる（§29：開発中は古いセーブデータとの互換性を持たない）。
 * discarded が真なら、捨てたセーブデータがあった（「新しい世界から始める」と一言出す）。
 */
export function loadSave(snapshot?: string): { save: SaveData | null; discarded: boolean } {
  try {
    if (snapshot !== undefined) {
      try {
        const saved = JSON.parse(snapshot) as SaveData;
        if (saved.version === SAVE_VERSION) return { save: saved, discarded: false };
      } catch { /* 壊れた定期保存は読み飛ばす */ }
      localStorage.removeItem(AUTOSAVE_KEY);
    }
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { save: null, discarded: snapshot !== undefined };
    const s = JSON.parse(raw) as SaveData;
    if (s.version === SAVE_VERSION) return { save: s, discarded: false };
    localStorage.removeItem(AUTOSAVE_KEY);
    localStorage.removeItem(SAVE_KEY);
    return { save: null, discarded: true };
  } catch {
    return { save: null, discarded: false };
  }
}
