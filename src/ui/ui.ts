import type { FxLevel } from '../render/renderer';
// 画面の文字と枠（DOM）。ドット絵の枠・アイコン・▶カーソルで、ゲームらしい手触りにする。
// 上部の時刻と資源、下部の体力、できごと、ミニマップ、手帳、メニュー、対話。
import { carryMax, load, RES_NAMES, RES_ORDER, pickDrop } from '../game/expedition';
import * as Watch from '../game/watch';
import { settlementAt, watchCount } from '../game/settlement';
import { followers, followMax } from '../game/travel';
import type { Game } from '../game/game';
import type { Resident, LogEntry } from '../game/types';
import { damageBar, LOG_LINES, LOG_SECONDS, TOAST_SECONDS, type HudFrame } from './hud';
import { phaseName, eraOf, eraText, seasonName, seasonDays, dayOf, dayArc, type Clock, type WorldCalendar } from '../game/time';
import { yearLabel, settlementAge } from '../game/calendar';
import { tier, stageLine } from '../game/village';
import { personLabel } from '../game/lines';
import { BUILD_DEFS, nameOf } from '../game/buildings';
import { PROWLING, SEASON_NAMES } from '../game/constants';
import { iconURL, iconSize, installPixelArt, uiScale } from './pixelart';
import { kanjiNum } from '../world/history';
import { TRAITS } from '../world/traits';
import { KIND_NAMES } from '../world/names';
import { BIOME_NAMES } from '../world/terrain';
import * as Eq from '../game/equipment';
import { setMap } from './png';
import { MapPixels, buildGround, drawMinimap, drawFullMap, prepareAtlas, type Ground } from './map';
import * as Funeral from '../game/funeral';
import * as Records from '../game/records';
import * as Miasma from '../game/miasma';
import type { Drop } from '../game/types';
import * as Hero from '../game/hero';
import * as Birth from '../game/birth';
import * as Cands from '../game/candidates';
import * as Milestones from '../game/milestones';
import * as Memory from '../game/memorylapse';
import * as Review from '../game/review';
import type * as Flow from '../game/flow';
import * as Skills from '../game/skills';
import * as Events from '../game/events';
import { jobBoard } from '../interact';
import { JOB_NAMES } from '../game/lines';
import * as Kin from '../game/kin';
import * as Oath from '../game/oath';
import { makeLogo } from './logo';

/** UI の幅（UI のピクセル）がこれより狭ければ、HUD を狭い並びにする。1280 で今の並びのまま、1240 なら記録と下の欄がまだぶつからない。 */
const NARROW_UI_W = 1240;
const WEATHER_NAMES: Record<string, string> = { clear: '晴れ', cloudy: '曇り', rain: '雨', storm: '雷雨', snow: '雪', fog: '霧' };
const WEATHER_ICON: Record<string, string> = { clear: 'sun', cloudy: 'cloudy', rain: 'rain', storm: 'storm', snow: 'snow', fog: 'fog' };

/** 遊び方の画面の心得（第1〜第5段階の行動）。 */
/** 手帳の手引き（Tab で開く最後のページ）。 */
const GUIDE: [string, string][] = [
  ['暦', '一年は春・夏・秋・冬と巡り、季節はおよそ五日で移る。人は年が変わるたびに一つ歳を取る。年は、疫病が始まった大崩れの年から数える。終わった年は、その年のいちばん大きな出来事で呼ばれる（年代記）。画面上部の丸は、いまの季節の日。塗られた丸のうち、いちばん右が今日。最後の菱形の日の夜は、死者が群れて来る（冬の終わりの晩がいちばん多い）。'],
  ['一生', 'あなたはこの世界に生きる一人。何人かの候補から、誰として生まれるかを選ぶ。死ねば一生を振り返り、同じ世界の子・縁者・縁のある人・同じ集落の誰か・生まれを選ぶ誰かとして続ける。死ねば荷はその場に残り、身に着けた物は弔いの後に拾える。聖堂の剣と鎧は共に葬る。大崩れの後、この地で四十を越えて生きる者は少ない。'],
  ['技', '耕す・集める・狩る・建てる・鍛える・治す・弔う・戦う・運ぶ・話す。手を動かすほど育ち、上がるほど伸びにくい。技が 30 と 60 に届くと、できることが増える（手帳の最初のページ）。'],
  ['働く', '畑・木・岩・建てかけの建物・仕留めた獣を F で調べると、自分で働ける。鍛える 30 で武具を自分で打ち、治す 30 で手当て、弔う 30 で亡骸を自分で弔える。'],
  ['務め', '15 歳で、家の仕事を継ぐか、別の務めか、旅か、修道院かを選ぶ。務めは掲示板で変えられる。墓守・薬師・行商人・鐘つき・祓い手は、それぞれ得る物と手放す物がある。'],
  ['騎士になる', '騎士を求める聖堂で誓いを立てれば、その集落を守る騎士になる。聖堂の剣と鎧を授かり、「戦う」が伸びやすく、皆に敬われる。代わりに、結ばれず子を持たず、夜は籠もらず門に立つ。夜に集落を空けて被害が出れば信頼を失い、重ねれば誓いを解かれる。倒れれば、ほかの人と同じく最期になる。誓いは聖堂で解け（剣と鎧は返す）、ほかの聖堂で立て直せば仕える集落を移せる。'],
  ['戦う', '攻撃・防御・回避はスタミナを使う。体力が尽きればその場で死ぬ（騎士も同じ）。屍者に噛まれれば感染もする。武器と「戦う」の技で強さが違う。松明は闇を払い、死霊と凍え屍を弱らせるが、盾は持てない。骸骨兵と屍騎士は盾で身を守る。構えを崩せ。'],
  ['食べる・休む', '腹の具合は、画面下のパンのアイコンのゲージ。減ると、自分の集落の中なら蓄えから、外なら運んでいる食料から勝手に食べる。遠出の前は聖堂か倉庫で食料を受け取っておけ。腹が空になると体力が減っていく。食べていれば傷は少しずつ癒える。昼なら家か聖堂で夕方まで休める。騎士でなければ、夜は家に籠もって朝を待てる。'],
  ['共に戦う', 'NPC の騎士は、集落へ死者を送ってくる祭壇に挑みに出る。そばにいれば、共に主と斬り合える。'],
  ['守る', '夜は墓所と廃村から死者が来る。夕方の見張りの言葉で、静かな夜か大きな群れかが分かる。'],
  ['建てる', '何を建てるかは住民が決める。掲示板に、次に建てる物とその理由が出る。'],
  ['狩り弓', '自分の集落の倉庫か聖堂で木材から弓と矢を作る。X で予備の武器に持ち替える。左ボタンで引き、狙いの印が明るくなったら離す。右ボタンで中断する。弓を手にしている間は盾も松明も使えない。'],
  ['鉄と武具', '廃村の瓦礫・灰の荒野の錆びた残骸・古戦場の武具の残骸から鉄を拾う。I で「装備と持ち物」を開く。運べる重さは背中の装備と「運ぶ」の技で決まる。鍛冶場で鉄を払って頼むと、昼のうちに打ち上がる。'],
  ['穢れ', '穢れは、その土地にたまった弔われない死。黒い地面の広さで濃さが分かり、その上の畑は実らない。穢れが 50 以上の地には祭壇ができ（廃村では町の目印や聖堂の跡、特別な場所と歴史の場所では真ん中の目印が穢れの元になる）、主と番人が出て、夜に死者が湧く。祭壇と穢れの元は夜ごとに穢れを育てる。'],
  ['浄化', 'その地の主を討てば死者は湧かなくなり（鎮まりかけ）、残った骸を火に送るまでに穢れが 40 以上減る。主のいない地では、番人を退けて穢れの元を火に送れば同じになる。残りは骨を弔い（一つ 5）、司祭が清めて（5）、25 を切れば鎮まる。浄化した地は住民が資材を拾い、畑を作り、住み直せる。'],
  ['皆で鎮める', '集落の司祭は、近くの祭壇のない地へ出向いて骨を弔い清める。騎士のいる集落では、その騎士が見張りを率いて近くの弱い祭壇に挑む。騎士がいなくても、「戦う」60 の見張りがいれば挑む。誰が鎮めても、恵みは世界に効く。報いの武具や記録は祭壇の跡に残る。'],
  ['弔い', '亡骸は司祭が運んで弔う。墓地に空きがあれば埋葬、なければ木材 10 で火葬。感染で死んだ者は必ず焼く。弔わなければ、死んだ後の最初の夜明けを越えた次の夕暮れに、その人の姿のまま起き上がる。'],
  ['担ぐ', '亡骸と骨は F で担げる。担いでいる間は歩みが遅く、跳んでかわせない。斬る・盾を構えるとその場に下ろす。集落の墓地・灰の碑・聖堂のそばで F を押せば下ろして弔ってもらえる。周りに何もない所で F を押すと、その場に下ろす。'],
  ['感染', '屍者に噛まれた者は、約 4 割で感染する。感染した日から数えて三日目の夕暮れに死に、その夜のうちに起き上がる。司祭が薬草を使えば治る。薬草がなければ一度だけ一日延びる。'],
  ['再び穢れる', '弔われずに起き上がった死者は、1200 歩以内の地の穢れを 8 濃くする。集落が落ちれば、その跡は穢れた地になる。祭壇のない地も、穢れが 50 に戻れば祭壇ができる。近くに生きている集落があれば、穢れは日に 1 ずつ引く。'],
  ['運ぶ・守る', 'ほかの集落の聖堂か倉庫で、運んできた物を納められる。「道中を守る」を選べば、旅の者や移り住む者を数人まで（「運ぶ」の技で増える）行き先まで守って歩ける。'],
  ['天候', '雨と嵐の夜は篝火と松明が弱る。霧の夜は見張りも兆しを掴みにくい。雪の日は足取りが重い。春と嵐の日は浅瀬が渡れず、冬は川が凍ってどこでも渡れる。'],
  ['変わり種', '沼の溺れ屍は斬ると泥を撒いて足を遅くする。灰の荒野の灰被りは倒れる時に灰を撒く。高地と冬の凍え屍は硬いが火に弱い。森の枝絡みは木の間で待ち伏せる。'],
  ['住民の助言', '初めての場面（夕方・亡骸・感染・深い傷・廃村・祭壇・ほかの集落）では、近くの住民が一度だけ教えてくれる。言葉はできごとにも残る。設定で切り替えられる。'],
  ['手帳', 'ページは、住民・知っている集落・地図・古い記録・この世界の記録・手引き。陥落した集落の跡を調べれば、その最後が記録に残る。'],
  ['人物の記録', '住民のページから、その人の記録をファイルに保存・読み込みできる。読み込んだ人は流れ者として門に来る。世界が終わる時に選んだ一人は、次の世界へ引き継がれる。'],
];

export interface DialogOption {
  label: string;
  action: () => void;
  disabled?: boolean;
  note?: string;
  /** 行の右に並べる今の値（設定の一覧）。 */
  value?: string | HTMLElement;
  /** ←→ で値を上げ下げする行（音量）。この行は決定では何もしない。 */
  adjust?: (d: number) => void;
  /** 選んでいる時だけ、一覧の下に一行出す説明。 */
  desc?: string;
  /** カーソルが来た時に呼ぶ（生まれの候補の詳しい中身を出す）。 */
  onFocus?: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const iconCache = new Map<string, string>();
function icon(name: string): HTMLImageElement {
  let url = iconCache.get(name);
  if (!url) {
    url = iconURL(name);
    iconCache.set(name, url);
  }
  const img = el('img', 'icon');
  img.src = url;
  const [w, h] = iconSize(name);
  // アイコンは文字の高さに合わせて 2 倍で描く。
  img.style.width = `calc(var(--s) * ${w * 2}px)`;
  img.style.height = `calc(var(--s) * ${h * 2}px)`;
  img.alt = '';
  return img;
}

/** 少しずつ文字を出す（タイプライター）。 */
interface Typing {
  nodes: { el: HTMLElement; text: string }[];
  shown: number;
  total: number;
}

/** 季節の日を並べた印（過ぎた日は塗り、今日は縁取り、最後の日だけ形を変える）。言葉は添えない（§33 の 28）。 */
function seasonPips(cal: WorldCalendar, day: number): HTMLElement {
  const box = el('span', 'pips');
  const n = seasonDays(cal, day), d = dayOf(cal, day);
  for (let i = 1; i <= n; i++) box.appendChild(el('span', `pip${i < d ? ' past' : i === d ? ' now' : ''}${i === n ? ' last' : ''}`));
  return box;
}

/** 日の弧：昼は日が、夜は月が、弧の上を左から右へ渡る。 */
function dayArcEl(cal: WorldCalendar, c: Clock): HTMLElement {
  const a = dayArc(cal, c);
  const ang = Math.PI * (1 - a.at);
  const x = 13 + Math.cos(ang) * 10, y = 13 - Math.sin(ang) * 10;
  const box = el('span', `arc${a.night ? ' night' : ''}`);
  box.innerHTML = `<svg viewBox="0 0 26 15" width="26" height="15"><path d="M3 13 A10 10 0 0 1 23 13" fill="none" stroke="currentColor" stroke-width="1" opacity="0.45"/><line x1="1" y1="13.5" x2="25" y2="13.5" stroke="currentColor" stroke-width="1" opacity="0.3"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" class="orb"/></svg>`;
  return box;
}

export class UI {
  readonly root: HTMLElement;
  private top: HTMLElement;
  private hpFill: HTMLElement;
  private hpGhost: HTMLElement;
  private hpText: HTMLElement;
  private stFill: HTMLElement;
  private fdBar: HTMLElement;
  private fdFill: HTMLElement;
  private offhand: HTMLElement;
  private carry: HTMLElement;
  private who: HTMLElement;
  private logBox: HTMLElement;
  private mini: HTMLElement;
  // style.css の .map-area と同じ大きさ。高さは自分の集落の柵の輪が収まるまで取る。
  private miniPixels = new MapPixels(180, 106);
  private miniBase: Ground | null = null;
  /** カメラの向き（ラジアン。main.ts が毎フレーム渡す）。ミニマップに画面の上の向きを出すのに使う。 */
  camAngle = 0;
  private modal: HTMLElement;
  private bannerEl: HTMLElement;
  private toastEl: HTMLElement;
  private restEl: HTMLElement;
  private toastT = 0;
  private hudT = 0;
  private hudKey = '';
  private ghostHp = 1;
  private lastLogAt = -1e9;
  private typing: Typing | null = null;
  private opts: { el: HTMLElement; opt: DialogOption }[] = [];
  private cursor = 0;
  /** 遊んでいる最中から対話を開いた時刻（開いた直後の決定を受けないため。ウィンドウからウィンドウへ移った時は 0）。 */
  private optsAt = 0;
  private static readonly OPEN_GUARD_MS = 250;
  /** 選んでいる行の説明を出す所（説明のある一覧の時だけ）。 */
  private optDesc: HTMLElement | null = null;
  /** 開いている画面の種類。 */
  mode: 'none' | 'dialog' | 'notebook' | 'menu' | 'intro' | 'closing' = 'none';
  /** 住民手帳のページ（住民・集落）。 */
  notebookPage: 'self' | 'people' | 'places' | 'map' | 'lore' | 'world' | 'guide' = 'people';
  /** 始まりの画面に出す、この世界の一言（性格）。 */
  worldIntro: string | null = null;
  tracked: number | null = null;
  /** 人生と人生の間の早送りの景色（§33 の 32）：画面の下に重ねる年代記の行。 */
  private lapseEl: HTMLElement;
  private lapseLines: HTMLElement;
  private lapseHint: HTMLElement;
  private flowShown = 0;
  /** 早送りを飛ばす（「飛ばす」を押した・Enter）。 */
  onLapseSkip: (() => void) | null = null;
  /** これまでを早送りの景色で見せる（main が景色とカメラを受け持つ。§33 の 31）。無ければ羊皮紙のページで見せる。 */
  onMemories: ((onStart: () => void) => void) | null = null;
  /** 一時停止のメニューの「写真モード」（main が持つ写真モードに入る。§57）。メニューを閉じてから呼ぶ。 */
  onPhoto: (() => void) | null = null;

  /** 写真モード（§57）の間は HUD を丸ごと隠す。状態は main が持つ（ui/photo.ts）。 */
  set photo(on: boolean) {
    this.root.classList.toggle('photo', on);
  }
  private lapseHead: HTMLElement;
  private notebookSel: number | null = null;
  private notebookGame: Game | null = null;
  onNewWorld: (() => void) | null = null;
  onVolume: ((v: number) => void) | null = null;
  onMusicVolume: ((v: number) => void) | null = null;
  onFx: ((level: FxLevel) => void) | null = null;
  onFps: ((on: boolean) => void) | null = null;
  onTips: ((on: boolean) => void) | null = null;
  onReport: ((on: boolean) => void) | null = null;
  fxLevel: FxLevel = 'high';
  showFps = false;
  tipsOn = true;
  /** 開発者に記録を送るか（設計書 §43）。 */
  reportOn = true;
  onClose: (() => void) | null = null;
  /** カーソルを動かした・決めた時の音。 */
  onSound: ((kind: 'move' | 'select') => void) | null = null;
  volume = 0.6;
  /** 音楽の音量（環境音・効果音と分ける。§35）。 */
  musicVolume = 0.7;
  scale = 2;

  constructor(parent: HTMLElement, private showMap: (img: ImageData, box: DOMRect) => void) {
    installPixelArt();
    this.root = el('div', 'ui');
    parent.appendChild(this.root);

    this.top = el('div', 'hud-top iron');
    this.root.appendChild(this.top);

    const bottom = el('div', 'hud-bottom iron');
    const hpM = el('div', 'meter');
    const hp = el('div', 'bar hp thin');
    this.hpGhost = el('div', 'ghost');
    this.hpFill = el('div', 'fill');
    this.hpText = el('div', 'bar-text');
    hp.append(this.hpGhost, this.hpFill, el('div', 'ticks'), this.hpText);
    hpM.append(icon('heart'), hp);
    const stM = el('div', 'meter');
    const st = el('div', 'bar st thin');
    this.stFill = el('div', 'fill');
    st.append(this.stFill);
    stM.append(icon('stamina'), st);
    // 満腹。勝手に食べる分、腹の具合はいつも見えるようにする。
    const fdM = el('div', 'meter');
    this.fdBar = el('div', 'bar fd thin');
    this.fdFill = el('div', 'fill');
    this.fdBar.append(this.fdFill);
    fdM.append(icon('food'), this.fdBar);
    this.offhand = el('div', 'offhand');
    this.carry = el('div', 'carry');
    this.who = el('div', 'who');
    bottom.append(this.who, hpM, stM, fdM, this.offhand, this.carry);
    this.root.appendChild(bottom);

    this.logBox = el('div', 'log iron idle');
    this.root.appendChild(this.logBox);

    const miniWrap = el('div', 'minimap iron');
    this.mini = el('div', 'map-area');
    miniWrap.appendChild(this.mini);
    this.root.appendChild(miniWrap);

    this.bannerEl = el('div', 'banner');
    this.root.appendChild(this.bannerEl);
    this.toastEl = el('div', 'toast iron');
    this.root.appendChild(this.toastEl);
    this.restEl = el('div', 'resting', '休んでいる……');
    this.root.appendChild(this.restEl);

    this.lapseEl = el('div', 'lapse');
    this.lapseLines = el('div', 'lapse-lines');
    this.lapseHint = el('div', 'lapse-hint small');
    this.lapseHead = el('div', 'lapse-head');
    this.lapseEl.append(this.lapseHead, this.lapseLines, this.lapseHint);
    this.root.appendChild(this.lapseEl);

    this.modal = el('div', 'modal');
    this.root.appendChild(this.modal);
    this.resize();
  }

  /** 画面の大きさが変わったら拡大率を決め直す。 */
  resize(): void {
    this.scale = uiScale();
    document.documentElement.style.setProperty('--s', String(this.scale));
    // UI の幅（ウィンドウの幅 ÷ 拡大率）が狭い時は、記録と告知を下の欄にぶつからない並びにする（style.css の .narrow）。
    document.documentElement.classList.toggle('narrow', window.innerWidth / this.scale < NARROW_UI_W);
    this.fitTop();
  }

  /** 上の欄が二段に折り返した時、行の端に来た区切りの線を隠す。 */
  private fitTop(): void {
    const seps = [...this.top.querySelectorAll<HTMLElement>(':scope > .sep')];
    for (const sp of seps) sp.style.display = '';
    for (const sp of seps) {
      const a = sp.previousElementSibling as HTMLElement | null, b = sp.nextElementSibling as HTMLElement | null;
      if (a && b && a.offsetTop !== b.offsetTop) sp.style.display = 'none';
    }
  }

  get blocking(): boolean {
    return this.mode !== 'none';
  }

  // ---- 毎フレーム ----

  update(g: Game, dt: number, fixed?: HudFrame): void {
    // 枠の位置は、ほかの表示を書き換える前に読む。
    this.drawMinimap(g);
    if (import.meta.env?.DEV && fixed) {
      // 撮影では途中から描画を開始したり、同じフレームを再描画したりする。非表示だった期間の状態も反映する。
      this.hudT = 0;
      this.ghostHp = fixed.ghostHp;
      this.toastEl.textContent = fixed.toast;
      this.toastEl.style.opacity = '0';
      this.toastT = fixed.toastT;
      this.logBox.replaceChildren();
      for (const entry of fixed.lines) this.pushLog(entry);
      this.lastLogAt = fixed.logAge > LOG_SECONDS ? -1e9 : performance.now();
      // 別の世界の同じ番号の人物や所持量を引き継がない。
      if (!this.hudKey) {
        delete this.who.dataset.k;
        delete this.carry.dataset.k;
      }
      // 通常プレイでは昼夜をそれぞれ 24 等分してキャッシュする。撮影では開始フレームに依存せず日の弧を同じ位置に描く。
      this.hudKey = '';
    }
    // 一生が終わってから続ける人を選ぶまで、下の欄（亡くなった人の体と持ち物）は隠す。
    this.root.classList.toggle('over', !!g.lifeOver);
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.25;
      this.renderTop(g);
    }
    const k = g.body;
    const hpF = Math.max(0, k.hp / k.maxHp);
    // 減った分を白く残してから縮める。
    this.ghostHp = damageBar(hpF, this.ghostHp, dt);
    this.hpFill.style.width = `${hpF * 100}%`;
    this.hpGhost.style.width = `${this.ghostHp * 100}%`;
    // 倒れて減った最大体力は、夜明けまで戻らない（§45）。減っている間は、元の最大を括弧に残す。
    // 倒れている間は何も書かない。倒れたことは画面の闇と鼓動ともがく姿で伝わり、棒の文字は読まれない。
    const cap = Math.round(k.maxHp - (k.cut ?? 0));
    this.hpText.textContent = k.dead || k.down ? '' : cap < k.maxHp ? `${Math.ceil(k.hp)}/${cap}（${k.maxHp}）` : `${Math.ceil(k.hp)}/${k.maxHp}`;
    this.stFill.style.width = `${Math.max(0, k.stamina / k.maxStamina) * 100}%`;
    // 主人公（名・年齢・生き方）と、空腹と感染（§26）。
    const hr = Hero.heroOf(g);
    if (hr) {
      this.fdFill.style.width = `${Math.max(0, Math.min(100, hr.satiety))}%`;
      const hungry = hr.satiety <= 0 ? 'starving' : hr.satiety < 30 ? 'hungry' : '';
      this.fdBar.classList.toggle('low', hungry !== '');
      const sick = hr.infectedDay != null;
      const wk = `${hr.id}|${Math.floor(hr.age)}|${hr.job}|${Hero.sworn(g)}|${hungry}|${sick}`;
      if (this.who.dataset.k !== wk) {
        this.who.dataset.k = wk;
        this.who.innerHTML = '';
        this.who.append(el('span', '', hr.name), el('span', 'small', `${Math.floor(hr.age)}歳・${Hero.sworn(g) ? '騎士' : personLabel(hr.age, hr.job, hr.sex, hr.role)}`));
        // 腹が空になると体力が減っていくので、ただの空腹と言い分ける。
        if (hungry) this.who.append(el('span', 'small warn', hungry === 'starving' ? '飢え' : '空腹'));
        if (sick) this.who.append(el('span', 'small warn', '感染'));
      }
    }
    const oh = Eq.activeOffhand(g), outfit = hr?.outfit;
    const aloft = Watch.heroAloft(g);
    const bow = !aloft && outfit?.worn.sword?.type === 'bow';
    const arrows = bow ? Eq.arrowCount(outfit.pack) : 0;
    const spare = !aloft ? Eq.spare(outfit) : undefined;
    const next = spare && Eq.nameOf(g, spare);
    const ohKey = [oh, bow, arrows, next].join('|');
    if (this.offhand.dataset.k !== ohKey) {
      this.offhand.dataset.k = ohKey;
      this.offhand.innerHTML = '';
      if (bow) this.offhand.append(icon('arrow'), el('span', arrows ? '' : 'warn', '矢 ' + arrows));
      else if (oh === 'both') this.offhand.append(el('span', '', '両手'));
      else this.offhand.append(icon(oh), el('span', '', oh === 'shield' ? '盾' : '松明'), el('span', 'small', '［R］'));
      if (next) this.offhand.append(el('span', 'small', '［X］' + next));
      this.offhand.classList.toggle('torch', !bow && oh === 'torch');
    }

    const iron = k.carrying.iron ?? 0, food = k.carrying.food ?? 0, herb = k.carrying.herb ?? 0, wood = k.carrying.wood ?? 0, stone = k.carrying.stone ?? 0;
    const fl = followers(g).length;
    const cc = Funeral.corpseOf(g, k.corpse);
    const corpse = cc ? (cc.bones ? Funeral.corpseName(g, cc) : `${Funeral.corpseName(g, cc)}の亡骸`) : '';
    const weight = load(g), limit = carryMax(g);
    const ck = `${weight}|${limit}|${iron}|${food}|${herb}|${wood}|${stone}|${fl}|${corpse}`;
    if (this.carry.dataset.k !== ck) {
      this.carry.dataset.k = ck;
      this.carry.innerHTML = '';
      const any = weight + fl > 0 || !!corpse;
      this.carry.style.display = any ? '' : 'none';
      if (weight > 0) {
        if (iron) this.carry.append(icon('iron'), el('span', '', String(iron)));
        if (food) this.carry.append(icon('food'), el('span', '', String(food)));
        if (herb) this.carry.append(icon('herb'), el('span', '', String(herb)));
        if (wood) this.carry.append(icon('wood'), el('span', '', String(wood)));
        if (stone) this.carry.append(icon('stone'), el('span', '', String(stone)));
        this.carry.append(el('span', 'small', `荷 ${weight}/${limit} ［I］`));
      }
      if (corpse) this.carry.append(icon('corpse'), el('span', 'small', `${corpse}を担いでいる`));
      if (fl) this.carry.append(icon('people'), el('span', 'small', `連れ ${fl}/${followMax(g)}`));
    }
    for (const t of g.toasts) this.toast(t);
    g.toasts.length = 0;

    for (const e of g.newLog) this.pushLog(e);
    g.newLog.length = 0;
    const now = performance.now();
    this.logBox.classList.toggle('idle', now - this.lastLogAt > LOG_SECONDS * 1000 || this.logBox.children.length === 0);

    if (g.banner) {
      if (this.bannerEl.dataset.t !== g.banner.text + g.banner.sub) {
        this.bannerEl.dataset.t = g.banner.text + g.banner.sub;
        this.bannerEl.innerHTML = '';
        this.bannerEl.append(el('div', 'b-title', g.banner.text), el('div', 'b-sub', g.banner.sub));
      }
      const t = g.banner.t;
      // 段階的に出す（ドットらしく、なめらかにしない）。
      this.bannerEl.style.opacity = String(Math.round(Math.min(1, t * 1.5, (5 - t) * 0.8) * 4) / 4);
    } else this.bannerEl.style.opacity = '0';

    if (this.toastT > 0) {
      this.toastT -= dt;
      this.toastEl.style.opacity = this.toastT > 0.3 ? '1' : '0';
    }
    this.restEl.style.opacity = g.resting ? '1' : '0';
    // 獣の姿で夜を過ごしている主人公（設計書 §28）：休んでいるのではない。
    // メニューを開いている間の F は選ぶ方なので、起きる案内は出さない。
    const restText = g.body.inside === PROWLING ? '……' : this.mode === 'none' ? '休んでいる……　F：起きる' : '休んでいる……';
    if (this.restEl.textContent !== restText) this.restEl.textContent = restText;
    this.updateTyping(dt);
  }

  /** 上部に出す集落：いまいる集落、外にいれば主人公の集落。家のない主人公（§30）が外にいれば、なし。 */
  private hudSettlement(g: Game) {
    return settlementAt(g, g.body.x, g.body.y, 80) ?? (Hero.housed(g) ? g.home : undefined);
  }

  private renderTop(g: Game): void {
    const c = g.clock;
    const place = this.hudSettlement(g);
    const s = place?.stock ?? { food: 0, wood: 0, stone: 0, iron: 0, herb: 0 };
    const t = place ? tier(g, place) : null;
    const pop = !place || place.fallen ? 0 : g.rOf(place).length;
    const arc = dayArc(g.cal, c);
    const key = [c.day, Math.floor(arc.at * 24), phaseName(g.cal, c), g.weather, place?.id, place?.name, t?.name, pop, Math.floor(s.food), Math.floor(s.wood), Math.floor(s.stone), Math.floor(s.iron), Math.floor(s.herb), place?.arrows ?? 0, g.night, g.homeSid].join('|');
    if (key === this.hudKey) return;
    this.hudKey = key;
    this.top.innerHTML = '';
    const sep = () => el('div', 'sep');
    const when = el('div', 'grp');
    // 暦：年と季節、季節の日を印で（最後の印だけ形が違う。§33 の 28）、日の弧と時間帯の名前。数字の時刻は出さない。
    when.append(el('span', 'day', `${eraText(eraOf(g.cal, c.day))}　${seasonName(g.cal, c.day)}`), seasonPips(g.cal, c.day), el('span', 'vsep'), dayArcEl(g.cal, c), el('span', 'time', phaseName(g.cal, c)));
    const wx = el('div', 'grp');
    wx.append(icon(WEATHER_ICON[g.weather]), el('span', '', WEATHER_NAMES[g.weather]));
    const vil = el('div', 'grp');
    if (!place || !t) {
      vil.append(el('span', 'tier', '家はない（流れ者）'));
      this.top.append(when, sep(), wx, sep(), vil);
      this.fitTop();
      return;
    }
    vil.append(el('span', 'tier', `${place.id === g.homeSid ? '◆' : ''}${place.name}`), icon('people'), el('span', 'num', String(pop)));
    const res = el('div', 'grp');
    const r = (name: string, v: number, low: boolean) => {
      res.append(icon(name), el('span', `num${low ? ' low' : ''}`, String(Math.floor(v))));
    };
    r('food', s.food, s.food < pop * 2);
    r('wood', s.wood, false);
    r('stone', s.stone, false);
    r('iron', s.iron, false);
    if (s.herb >= 1) r('herb', s.herb, false);
    // 見張り台・石段のある集落は、射手の矢の数も（尽きかけたら赤く。§36）。
    if (Watch.hasPerch(g, place) || (place.arrows ?? 0) > 0) r('arrow', place.arrows ?? 0, (place.arrows ?? 0) < Watch.ARROW_LOW);
    this.top.append(when, sep(), wx, sep(), vil, sep(), res);
    this.fitTop();
  }

  private pushLog(e: LogEntry): void {
    const line = el('div', `log-line ${e.kind}`);
    // 短い括弧書き（「（食料 +19）」など）は途中で折り返さず、まとめて次の行へ送る。
    const lx = el('span', 'lx');
    // split は捕まえた括弧書きを奇数番目に入れる（偶数番目はそのほかの文。長い括弧書きの切れ端もこちら）。
    e.text.split(/(（[^（）]{1,12}）)/).forEach((part, i) => {
      if (!part) return;
      lx.appendChild(i % 2 ? el('span', 'nobr', part) : document.createTextNode(part));
    });
    line.append(el('span', 'lt', `${e.time}`), lx);
    this.logBox.appendChild(line);
    while (this.logBox.children.length > LOG_LINES) this.logBox.firstElementChild!.remove();
    this.lastLogAt = performance.now();
  }

  toast(text: string): void {
    if (!text) return; // 知らせることのない時（下ろす亡骸が見つからない時など）
    this.toastEl.textContent = text;
    this.toastT = TOAST_SECONDS;
    this.toastEl.style.opacity = '1';
  }

  resetWorld(): void {
    this.miniBase = null;
    this.hudKey = '';
    this.logBox.innerHTML = '';
  }
  // ---- ミニマップ（主人公のまわりの、踏み入れた所だけ。§42） ----

  private drawMinimap(g: Game): void {
    if (!this.miniBase) {
      const base = (this.miniBase = buildGround(g));
      // 手帳の地図のドット絵は、ゲームの空いている時に先に作っておく（開いた時に引っかからないように）。
      const later = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
      const make = () => { if (this.miniBase === base) prepareAtlas(g, base); };
      if (later) later(make, { timeout: 3000 });
      else setTimeout(make, 1000);
    }
    const box = this.mini.getBoundingClientRect();
    if (!box.width || getComputedStyle(this.mini).visibility === 'hidden') return;
    drawMinimap(this.miniPixels, g, this.miniBase, this.tracked, this.camAngle);
    this.showMap(this.miniPixels.image, box);
  }

  // ---- ウィンドウ ----

  closeModal(): void {
    if (this.mode === 'intro' || this.mode === 'closing') return;
    this.modal.innerHTML = '';
    this.modal.classList.remove('open');
    this.mode = 'none';
    this.typing = null;
    this.opts = [];
    this.onClose?.();
  }

  /** 開いているページ（設定とクレジットを開いている間は音をこもらせない。音量を確かめられるように）。 */
  panel = '';

  private openPanel(cls: string): HTMLElement {
    this.panel = cls;
    this.modal.innerHTML = '';
    this.modal.classList.add('open');
    this.opts = [];
    this.optDesc = null;
    this.typing = null;
    const panel = el('div', `panel iron ${cls}`);
    this.modal.appendChild(panel);
    return panel;
  }

  /** ▶ で選ぶ選択肢の並びを作る。def は最初にカーソルを置く位置。 */
  private optionList(options: DialogOption[], def: number): HTMLElement {
    const box = el('div', 'options');
    this.opts = [];
    this.optsAt = 0; // 対話の外のウィンドウでは待たない（前の対話の時刻を持ち越さない）。dialog() が並べた後に立て直す
    this.optDesc = null;
    options.forEach((o, i) => {
      const row = el('div', `opt${o.disabled ? ' disabled' : ''}`);
      row.append(el('span', 'lbl', o.label));
      if (o.note) row.append(el('span', 'note small', o.note));
      if (o.value != null) {
        row.classList.add('has-val');
        const v = el('span', 'opt-val');
        v.append(o.value);
        row.append(v);
      }
      row.onmouseenter = () => {
        if (!o.disabled) this.setCursor(i);
      };
      row.onclick = () => {
        if (o.disabled) return;
        this.setCursor(i);
        // 選択肢を押したら、選んだものとして扱う。文字送りの途中でも、出し切ってそのまま進む（キーの決定は、まず全文を出す）。
        this.finishTyping();
        this.confirm();
      };
      box.appendChild(row);
      this.opts.push({ el: row, opt: o });
    });
    if (options.some((o) => o.desc)) {
      this.optDesc = el('div', 'opt-desc small');
      box.appendChild(this.optDesc);
    }
    let start = Math.min(Math.max(0, def < 0 ? options.length + def : def), options.length - 1);
    while (start > 0 && options[start]?.disabled) start--;
    this.setCursor(start, true);
    return box;
  }

  private setCursor(i: number, silent = false): void {
    if (!this.opts.length) return;
    if (i !== this.cursor && !silent) this.onSound?.('move');
    this.cursor = i;
    this.opts.forEach((o, j) => o.el.classList.toggle('sel', j === i));
    if (this.optDesc) this.optDesc.textContent = this.opts[i]?.opt.desc ?? '';
    this.opts[i]?.opt.onFocus?.();
    this.opts[i]?.el.scrollIntoView({ block: 'nearest' });
  }

  /** 上下でカーソルを動かす。 */
  moveCursor(d: number): void {
    if (!this.opts.length) return;
    let i = this.cursor;
    for (let n = 0; n < this.opts.length; n++) {
      i += d;
      // 端で反対側へ回り込まない（「立ち去る」から下へ押して、いちばん上の取り返しのつかない行へ跳ばないように）。
      if (i < 0 || i >= this.opts.length) return;
      if (!this.opts[i].opt.disabled) break;
    }
    this.setCursor(i);
  }

  /** 決定。文字送りの途中なら、まず全文を出す。 */
  confirm(): boolean {
    if (this.typing && this.typing.shown < this.typing.total) {
      this.finishTyping();
      return true;
    }
    const o = this.opts[this.cursor];
    if (!o || o.opt.disabled || o.opt.adjust) return false;
    if (this.justOpened()) return true;
    this.onSound?.('select');
    o.opt.action();
    return true;
  }

  /** ←→ で、選んでいる行の値を上げ下げする（設定の音量）。上げ下げできる行でなければ false。 */
  adjust(d: number): boolean {
    const o = this.opts[this.cursor];
    if (!o?.opt.adjust || o.opt.disabled) return false;
    o.opt.adjust(d);
    return true;
  }

  /**
   * 遊んでいる最中から対話を開いた直後か。その間の決定は受けない（身かわしの Space・攻撃のクリックの続きで、見ないまま選ばないように）。
   * ウィンドウからウィンドウへ移った時は、前のウィンドウで選んだ続きの押し方なので止めない。
   */
  private justOpened(): boolean {
    return this.optsAt > 0 && performance.now() - this.optsAt < UI.OPEN_GUARD_MS;
  }

  /** 数字キーで選ぶ。 */
  pickOption(n: number): boolean {
    const o = this.opts[n - 1];
    if (!o || o.opt.disabled || this.justOpened()) return false;
    this.setCursor(n - 1, true);
    return this.confirm();
  }

  private startTyping(nodes: { el: HTMLElement; text: string }[]): void {
    for (const n of nodes) n.el.textContent = '';
    this.typing = { nodes, shown: 0, total: nodes.reduce((a, n) => a + n.text.length, 0) };
  }

  private updateTyping(dt: number): void {
    const t = this.typing;
    if (!t || t.shown >= t.total) return;
    t.shown = Math.min(t.total, t.shown + dt * 70);
    this.renderTyping();
  }

  private finishTyping(): void {
    if (!this.typing) return;
    this.typing.shown = this.typing.total;
    this.renderTyping();
  }

  private renderTyping(): void {
    const t = this.typing!;
    let left = Math.floor(t.shown);
    for (const n of t.nodes) {
      const k = Math.min(n.text.length, Math.max(0, left));
      n.el.textContent = n.text.slice(0, k);
      left -= n.text.length;
    }
  }

  /** 対話。話し手の名札、羊皮紙の本文、▶ の選択肢。カーソルは最後（立ち去る）に置く。 */
  dialog(title: string, body: (string | HTMLElement)[], options: DialogOption[], cursorAt = -1, hint = 'W/S：選択　F/Space：決定　Esc：閉じる'): void {
    const fromPlay = this.mode === 'none';
    this.mode = 'dialog';
    const p = this.openPanel('dialog');
    p.appendChild(el('div', 'nametag iron', title));
    const b = el('div', 'body parch');
    const typed: { el: HTMLElement; text: string }[] = [];
    for (const t of body) {
      if (typeof t === 'string') {
        const para = el('p', t.startsWith('（') ? 'note' : '');
        typed.push({ el: para, text: t });
        b.appendChild(para);
      } else b.appendChild(t);
    }
    p.appendChild(b);
    p.appendChild(this.optionList(options, cursorAt));
    if (fromPlay) this.optsAt = performance.now();
    p.appendChild(el('div', 'hint small', hint));
    this.startTyping(typed);
  }

  /**
   * 閉じられない問い（答えるしかない）。'intro' にして Esc で閉じず、一生の終わりの間に main が閉じて振り返りを開き直すこともない。
   * 案内からも Esc を外す。
   */
  ask(title: string, body: (string | HTMLElement)[], options: DialogOption[], cursorAt = 0, hint = 'W/S：選択　F/Space：決定'): void {
    this.dialog(title, body, options, cursorAt, hint);
    this.mode = 'intro';
  }

  // ---- 住民手帳 ----

  /** 手帳に載せる人：主人公の集落の住民（と、そこで亡くなった人）と、連れている人。 */
  private notebookPeople(g: Game): { living: Resident[]; dead: Resident[] } {
    const mine = (r: Resident) => r.sid === g.homeSid || !!r.trip?.follow;
    const living = g.residents.filter((r) => r.alive && mine(r)).sort((a, b) => b.age - a.age);
    const dead = g.residents.filter((r) => !r.alive && mine(r)).sort((a, b) => (b.deathDay ?? 0) - (a.deathDay ?? 0));
    return { living, dead };
  }

  notebook(g: Game, select?: number): void {
    this.mode = 'notebook';
    this.notebookPage = 'people';
    this.notebookGame = g;
    if (select != null) this.notebookSel = select;
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', `住民手帳　― ${g.home.name}`));
    const wrap = el('div', 'nb');
    const list = el('div', 'nb-list');
    const detail = el('div', 'nb-detail parch');
    const { living, dead } = this.notebookPeople(g);
    if (this.notebookSel == null || !g.resident(this.notebookSel)) this.notebookSel = living[0]?.id ?? dead[0]?.id ?? null;
    const order = [...living, ...dead];
    const rows: DialogOption[] = order.map((r) => ({ label: r.name, action: () => this.toggleTrack(g, r) }));
    const box = this.optionList(rows, Math.max(0, order.findIndex((r) => r.id === this.notebookSel)));
    // 名前の横に職業と年齢、見出しを差し込む。
    this.opts.forEach((o, i) => {
      const r = order[i];
      o.el.classList.add('nb-row');
      if (!r.alive) o.el.classList.add('dead');
      o.el.innerHTML = '';
      o.el.append(el('span', 'nm', r.name), el('span', 'jb small', r.alive ? personLabel(r.age, r.job, r.sex, r.role) : '故人'), el('span', 'jb small', `${Math.floor(r.age)}`));
      if (this.tracked === r.id) o.el.append(el('span', 'small', '◆'));
      o.el.onmouseenter = () => this.setCursor(i);
    });
    const head = (text: string) => el('div', 'nb-head small', text);
    list.appendChild(head(`生きている者 ${living.length}人`));
    Array.from(box.children).forEach((c, i) => {
      if (i === living.length && dead.length) list.appendChild(head(`亡き者 ${dead.length}人`));
      list.appendChild(c);
    });
    const r = g.resident(this.notebookSel);
    if (r) this.renderPerson(g, r, detail);
    wrap.append(list, detail);
    p.appendChild(wrap);
    p.appendChild(el('div', 'hint small', 'W/S：選択　F：位置を示す　Tab：集落のページ　Esc：閉じる'));
  }

  /** 住民手帳の「あなた」のページ：技・大事にしていること・問いと答え・同じ季節の子・この世界で生きた一生（§26）。 */
  self(g: Game): void {
    this.mode = 'notebook';
    this.notebookPage = 'self';
    const r = Hero.heroOf(g);
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', `住民手帳　― ${r ? Kin.fullName(r) : 'あなた'}`));
    const box = el('div', 'chron parch');
    const line = (d: string, text: string, cls = 'info') => {
      const l = el('div', `chron-line ${cls}`);
      l.append(el('span', 'd small', d), el('span', '', text));
      box.appendChild(l);
    };
    if (r) {
      const s = g.settlement(r.sid);
      const role = Hero.sworn(g) ? `${g.home.name}の聖堂で誓いを立てた騎士` : `${s?.name ?? '旅の空'}の${personLabel(r.age, r.job, r.sex, r.role)}`;
      // 開発の既定の騎士（startKnight）には生まれが無いので、その時は生まれを書かない。
      const born = Birth.birthName(r.birth);
      line('', `${Math.floor(r.age)}歳・${r.sex === 'm' ? '男' : '女'}・${role}。${born ? `${born}。` : ''}`, 'good');
      line('', `満腹 ${Math.round(r.satiety)}　${r.infectedDay != null ? `感染している（あと${Funeral.infectionLeft(g, r)}日。薬草で治る）` : ''}${Oath.distrusted(g, r) ? '　誓いを破り、信頼を失っている' : (r.stigmaUntil ?? -1) > g.clock.day ? '　周りから怖がられている' : ''}`);
      box.appendChild(el('div', 'nb-head small', '技（30 と 60 で、できることが増える）'));
      for (const id of Skills.SKILLS) {
        const v = Skills.skill(r, id);
        const row = el('div', 'sk-row');
        const bar = el('div', 'nb-bar');
        const f = el('div', 'nb-fill');
        f.style.width = `${Math.min(100, v)}%`;
        bar.appendChild(f);
        const [a, b] = Skills.SKILL_UNLOCKS[id];
        row.append(el('span', '', `${Skills.SKILL_NAMES[id]} ${Math.floor(v)}`), bar, el('span', 'small', `${v >= 30 ? '◆' : '◇'}${a}　${v >= 60 ? '◆' : '◇'}${b}`));
        box.appendChild(row);
      }
      const mv = Milestones.mainValue(r);
      if (mv) line('大事なもの', Object.entries(r.values ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${Milestones.VALUE_NAMES[k as keyof typeof Milestones.VALUE_NAMES]}（${n}）`).join('・'));
      for (const a of (r.answers ?? []).filter((x) => x.q).sort((x, y) => x.age - y.age)) line(`${a.age}歳`, `${a.q}――${a.a}`);
      const bond = g.resident(r.bondId ?? null);
      if (bond) line('縁のある人', `${bond.name}（${bond.alive ? `${g.settlement(bond.sid)?.name ?? '旅の空'}の${personLabel(bond.age, bond.job, bond.sex, bond.role)}・${Math.floor(bond.age)}歳` : '故人'}）`);
      const peers = g.life.peers.filter((id) => id !== r.id).map((id) => g.resident(id)).filter((o): o is Resident => !!o);
      if (peers.length) {
        box.appendChild(el('div', 'nb-head small', '同じ季節に生まれた者'));
        for (const o of peers) {
          const os = g.settlement(o.sid);
          line(o.name, o.alive ? `${os?.name ?? '旅の空'}の${personLabel(o.age, o.job, o.sex, o.role)}・${Math.floor(o.age)}歳${Hero.marked(r, `p${o.id}`) ? '（会ったことがある）' : ''}` : `${o.deathDay}日目に死んだ。${o.deathCause ?? ''}`, o.alive ? 'info' : 'death');
        }
      }
    }
    const lives = g.life.lives.map((id) => g.resident(id)).filter((o): o is Resident => !!o);
    if (lives.length > 1) {
      box.appendChild(el('div', 'nb-head small', 'この世界で生きた一生'));
      for (const o of lives) line(o.alive ? 'いま' : `享年${Math.floor(o.age)}`, `${o.name}　${Birth.birthName(o.birth)}${o.alive ? '' : `・${o.deathCause ?? ''}`}`, o.alive ? 'good' : 'info');
    }
    p.appendChild(box);
    p.appendChild(this.optionList([{ label: '住民のページへ', action: () => this.notebook(g) }, { label: '閉じる', action: () => this.closeModal() }], 0));
    p.appendChild(el('div', 'hint small', 'Tab：住民のページ　Esc：閉じる'));
  }

  /** 住民手帳の「この世界の記録」のページ：陥落した集落の最後と、遊んでいる間に起きたこと（設計書 §19）。 */
  worldRecord(g: Game): void {
    this.mode = 'notebook';
    this.notebookPage = 'world';
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', '住民手帳　― この世界の記録'));
    const box = el('div', 'chron parch');
    const fallen = g.settlements.filter((s) => s.fallen && g.fallSeen.includes(s.id));
    for (const s of fallen) {
      const fr = s.fallRecord;
      const line = el('div', 'chron-line death');
      line.append(el('span', 'd small', `${s.name}の跡`), el('span', '', fr
        ? `${fr.founded > 0 ? fr.founded + '日目に開かれ、' : ''}${s.fallenDay}日目に落ちた（${settlementAge(g, s)}）。死んだ者 ${fr.deaths}人。${fr.last ? `最後に死んだのは${fr.last}（${fr.lastCause}）。` : ''}${fr.fled.length ? `${fr.fled.join('と')}が逃げ延びた。` : '逃げ延びた者はいない。'}`
        : `${s.fallenDay}日目に落ちた（${settlementAge(g, s)}）。`));
      box.appendChild(line);
      if (fr?.names.length) {
        const sub = el('div', 'chron-line info');
        sub.append(el('span', 'd small', ''), el('span', 'small', fr.names.map((n) => `${n.name}（${n.day}日目・${n.cause}）`).join('、')));
        box.appendChild(sub);
      }
    }
    const left = g.settlements.filter((s) => s.fallen && !g.fallSeen.includes(s.id)).length;
    if (left) box.appendChild(el('p', 'small', `まだ訪ねていない陥落の跡が${left}つある。跡の瓦礫を調べれば、その集落の最後が分かる。`));
    // 弔いと蘇り：この世界で死んだ者の行く末を数える。
    const dead = g.residents.filter((r) => !r.alive);
    const count = (k: string) => dead.filter((r) => r.rest === k).length;
    const sum = el('div', 'chron-line info');
    sum.append(el('span', 'd small', '死者の行く末'), el('span', '', `死んだ者 ${dead.length}人　埋葬 ${count('buried')}・火葬 ${count('burned')}・起き上がった ${count('risen') + count('slain')}（うち討たれた ${count('slain')}）・弔いを待つ ${g.corpses.filter((c) => !c.knight).length}`));
    box.appendChild(sum);
    const defiled = g.world.sites.filter((s) => (g.siteState[s.id]?.defiled ?? 0) > 0);
    if (defiled.length) {
      const d = el('div', 'chron-line bad');
      d.append(el('span', 'd small', '再び穢れた地'), el('span', '', defiled.map((s) => `${s.name}${s.purified ? '（再び浄化）' : ''}`).join('、')));
      box.appendChild(d);
    }
    // 祭壇のない場所の穢れ（§20）。50 に戻れば、また祭壇ができる。
    const quiet = g.world.sites.filter((s) => !Miasma.sourceUp(g, s) && g.seen(s.x, s.y));
    if (quiet.length) {
      const d = el('div', 'chron-line info');
      d.append(el('span', 'd small', '祭壇のない地'), el('span', '', quiet.map((s) => `${s.name}（${Miasma.stateName(g, s)}・穢れ ${Math.round(Miasma.miasma(g, s))}）`).join('、')));
      box.appendChild(d);
    }
    if (!fallen.length && !dead.length) box.appendChild(el('p', '', 'まだ、何も刻まれていない。'));
    p.appendChild(box);
    p.appendChild(el('div', 'small', '弔われずに起き上がった死者は、近くの場所の穢れを濃くする。穢れが 50 に達すれば、その地にまた祭壇ができる。'));
    p.appendChild(this.optionList([{ label: '手引きのページへ', action: () => this.guide(g) }, { label: '住民のページへ', action: () => this.notebook(g) }, { label: '閉じる', action: () => this.closeModal() }], 0));
    p.appendChild(el('div', 'hint small', 'Tab：手引きのページ　Esc：閉じる'));
  }

  /** 住民手帳の「集落」のページ：訪れた集落の、最後に見た時の様子。 */
  places(g: Game): void {
    this.mode = 'notebook';
    this.notebookPage = 'places';
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', '住民手帳　― 知っている集落'));
    const box = el('div', 'chron parch');
    const known = g.settlements.filter((s) => s.seen || s.id === g.homeSid).sort((a, b) => (a.id === g.homeSid ? -1 : 0) - (b.id === g.homeSid ? -1 : 0) || a.id - b.id);
    for (const s of known) {
      const seen = s.seen;
      const knights = Oath.knightsOf(g, s).map((n) => n.name);
      const here = s.id === g.homeSid;
      const hr = Hero.heroOf(g);
      if (here && Hero.sworn(g) && hr) knights.unshift(`あなた（${hr.name}）`);
      const line = el('div', `chron-line ${seen?.fallen ? 'death' : here ? 'good' : 'info'}`);
      const name = `${here ? '◆' : ''}${s.name}`;
      let text: string;
      if (seen?.fallen) text = `廃村（${s.fallenDay ?? seen.day}日目に落ちた。${settlementAge(g, s)}）`;
      else if (here && !s.fallen) text = `住民 ${g.rOf(s).length}人・見張り ${watchCount(g, s)}人・騎士：${knights.length ? knights.join('、') : 'いない'}（自分の集落）`;
      else if (seen) text = `住民 ${seen.pop}人・見張り ${seen.watch}人・騎士：${seen.knight ? (knights.length ? knights.join('、') : 'いる') : 'いない'}　（${seen.day}日目に${seen.heard ? '行商人から聞いた' : '見た'}）`;
      else text = '';
      line.append(el('span', 'd small', name), el('span', '', text));
      box.appendChild(line);
      if (!seen?.fallen) {
        const sub = el('div', 'chron-line info');
        // 段階は表示にせず、文の中の言葉として書く（§32）。ほかの集落は、最後に見た時の段階。
        const now = here ? tier(g, s).index : seen?.stage ?? 0;
        sub.append(el('span', 'd small', ''), el('span', 'small', `${KIND_NAMES[s.kind]}・${BIOME_NAMES[s.biome] ?? ''}・${settlementAge(g, s, true)}。${stageLine(s, now)}。`));
        box.appendChild(sub);
        // 守って倒れた騎士（聖堂の前の剣は三本までだが、手帳には皆を残す。§32）。
        if (s.swords.length) {
          const fell = el('div', 'chron-line info');
          fell.append(el('span', 'd small', ''), el('span', 'small', `守って倒れた騎士：${s.swords.map((w) => `${w.name}（${w.day}日目）`).join('、')}`));
          box.appendChild(fell);
        }
      }
    }
    if (!known.length) box.appendChild(el('p', '', 'まだどの集落も訪れていない。'));
    p.appendChild(box);
    p.appendChild(el('div', 'small', '数字は最後に訪れた時のもの。いまは人が増えているかもしれないし、集落ごと落ちているかもしれない。'));
    p.appendChild(this.optionList([{ label: '地図のページへ', action: () => this.mapPage(g) }, { label: '住民のページへ', action: () => this.notebook(g) }, { label: '閉じる', action: () => this.closeModal() }], 0));
    p.appendChild(el('div', 'hint small', 'Tab：地図のページ　Esc：閉じる'));
  }

  /** 住民手帳の「地図」のページ：歩いた所だけを、その広さに合わせた縮尺で（§42）。 */
  mapPage(g: Game): void {
    this.mode = 'notebook';
    this.notebookPage = 'map';
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', '住民手帳　― 地図'));
    const c = el('img', 'nb-map');
    c.width = 560;
    c.height = 280;
    if (!this.miniBase) this.miniBase = buildGround(g);
    const map = new MapPixels(c.width, c.height);
    drawFullMap(map, g, this.miniBase, this.tracked);
    setMap(c, map.image);
    p.appendChild(c);
    p.appendChild(el('div', 'small', '歩いた所だけが描かれている。遠くまで歩くほど、地図は広がっていく。'));
    p.appendChild(this.optionList([{ label: '古い記録のページへ', action: () => this.lore(g) }, { label: '住民のページへ', action: () => this.notebook(g) }, { label: '閉じる', action: () => this.closeModal() }], 0));
    p.appendChild(el('div', 'hint small', 'Tab：古い記録のページ　Esc：閉じる'));
  }

  /** 住民手帳の「古い記録」のページ：この世界の性格と、訪ねて分かった始まる前の歴史（設計書 §17）。 */
  lore(g: Game): void {
    this.mode = 'notebook';
    this.notebookPage = 'lore';
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', '住民手帳　― 古い記録'));
    const box = el('div', 'chron parch');
    for (const t of g.world.traits) {
      const line = el('div', 'chron-line bad');
      line.append(el('span', 'd small', 'この世界'), el('span', '', `${TRAITS[t].name}。${TRAITS[t].desc}`));
      box.appendChild(line);
    }
    const recs = [...g.world.lore, ...g.extraLore].filter((r) => g.loreSeen.includes(r.id));
    for (const r of recs) {
      const line = el('div', 'chron-line info');
      line.append(el('span', 'd small', r.title), el('span', '', r.text));
      box.appendChild(line);
    }
    const left = g.world.lore.length - recs.length;
    if (left > 0) box.appendChild(el('p', 'small', `まだ知らない記録が${left}つある。墓所や廃村、遠くに見える場所を訪ねれば、何が起きたのかが分かるかもしれない。`));
    p.appendChild(box);
    p.appendChild(this.optionList([{ label: 'この世界の記録のページへ', action: () => this.worldRecord(g) }, { label: '住民のページへ', action: () => this.notebook(g) }, { label: '閉じる', action: () => this.closeModal() }], 0));
    p.appendChild(el('div', 'hint small', 'Tab：この世界の記録のページ　Esc：閉じる'));
  }

  /** 住民手帳の「手引き」のページ：できることを、事柄ごとに（第3〜第5段階）。 */
  guide(g: Game): void {
    this.mode = 'notebook';
    this.notebookPage = 'guide';
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', '住民手帳　― 手引き'));
    const box = el('div', 'chron parch');
    for (const [head, text] of GUIDE) {
      const line = el('div', 'chron-line info');
      line.append(el('span', 'd small', head), el('span', '', text));
      box.appendChild(line);
    }
    p.appendChild(box);
    p.appendChild(this.optionList([{ label: '住民のページへ', action: () => this.notebook(g) }, { label: '閉じる', action: () => this.closeModal() }], 0));
    p.appendChild(el('div', 'hint small', 'Tab/Esc：閉じる'));
  }

  /** 手帳でカーソルが動いたら、その人の詳細に切り替える。 */
  notebookCursorChanged(): void {
    if (this.mode !== 'notebook' || !this.notebookGame) return;
    const g = this.notebookGame;
    if (this.notebookPage !== 'people') return;
    const { living, dead } = this.notebookPeople(g);
    const order = [...living, ...dead];
    const r = order[this.cursor];
    if (!r || r.id === this.notebookSel) return;
    this.notebookSel = r.id;
    const detail = this.modal.querySelector('.nb-detail') as HTMLElement | null;
    if (!detail) return;
    detail.innerHTML = '';
    this.renderPerson(g, r, detail);
  }

  private toggleTrack(g: Game, r: Resident): void {
    if (!r.alive) return;
    this.tracked = this.tracked === r.id ? null : r.id;
    this.notebook(g, r.id);
  }

  private renderPerson(g: Game, r: Resident, d: HTMLElement): void {
    d.appendChild(el('h3', '', Kin.fullName(r)));
    const sub = r.alive
      ? `${personLabel(r.age, r.job, r.sex, r.role)}・${Math.floor(r.age)}歳・${r.sex === 'm' ? '男' : '女'}`
      : `${r.deathDay}日目に死去・享年${Math.floor(r.age)}`;
    d.appendChild(el('div', 'nb-sub', sub));
    if (!r.alive && r.deathCause) d.appendChild(el('div', 'nb-sub', r.deathCause));
    if (!r.alive) {
      const rest = Funeral.restText(g, r);
      if (rest) d.appendChild(el('div', 'nb-sub', rest));
    }
    if (r.alive && r.infectedDay != null) {
      const left = Funeral.infectionLeft(g, r);
      d.appendChild(el('div', 'nb-sub warn', `感染している（${left <= 1 ? '今日の夕暮れに死んで起き上がる' : `あと${left}日`}）。司祭が薬草を使えば治る。`));
    }
    if (r.legacy) d.appendChild(el('div', 'nb-sub', `遠い土地（${r.legacy.world.settlement}）から来た人。`));
    if (r.alive) {
      const st = (name: string, v: number) => {
        const s = el('div', 'nb-stat');
        const bar = el('div', 'nb-bar');
        const f = el('div', `nb-fill${v < 35 ? ' low' : ''}`);
        f.style.width = `${Math.max(0, Math.min(100, v))}%`;
        bar.appendChild(f);
        s.append(el('span', '', name), bar);
        return s;
      };
      d.append(st('健康', r.hp), st('満腹', r.satiety), st('体力', r.energy));
      const home = g.building(r.homeId);
      const where = r.inside != null ? `${nameOf(g.building(r.inside) ?? { type: 'house' })}の中` : '外';
      d.appendChild(el('div', 'nb-line', r.trip ? `旅の途中（${g.settlement(r.trip.to)?.name ?? '行き先を探している'}へ）` : `住まい：${home ? BUILD_DEFS[home.type].name : '聖堂'}　いま：${where}`));
      const tb = el('div', 'track-btn', this.tracked === r.id ? '位置を示すのをやめる' : '位置を示す');
      tb.onclick = () => this.toggleTrack(g, r);
      d.appendChild(tb);
    }
    const fam = el('div', 'nb-family');
    fam.appendChild(el('h4', '', '家系'));
    const link = (id: number | null, rel: string) => {
      const o = g.resident(id);
      if (!o) return;
      const a = el('span', `fam ${o.alive ? '' : 'dead'}`, `${rel}：${o.name}${o.alive ? '' : '（故）'}`);
      a.onclick = () => this.notebook(g, o.id);
      fam.appendChild(a);
    };
    link(r.parents[0], '父');
    link(r.parents[1], '母');
    link(r.spouseId, r.sex === 'm' ? '妻' : '夫');
    for (const c of r.children) link(c, g.resident(c)?.sex === 'm' ? '息子' : '娘');
    if (fam.children.length === 1) fam.appendChild(el('div', 'nb-none', '身寄りはない。'));
    d.appendChild(fam);
    d.appendChild(el('h4', '', '人物の記録'));
    // 世界の外へ持ち出せる形式でエクスポート・インポートする（設計書 §19。第9段階の下準備）。
    const io = el('div', 'rec-io');
    const ex = el('div', 'track-btn', 'ファイルに保存');
    ex.onclick = () => { Records.download(Records.makeRecord(g, r)); this.toast(`${r.name}の記録をファイルに保存した。`); };
    const im = el('div', 'track-btn', 'ファイルから読み込む');
    im.onclick = () => Records.pickFile((text) => this.toast(text ? Records.importText(g, text) : 'ファイルを読み込めなかった。'));
    io.append(ex, im);
    d.appendChild(io);
    for (const n of r.record.slice().reverse()) {
      const line = el('div', 'rec');
      line.append(el('span', 'd small', `${n.day}日目`), el('span', '', n.text));
      d.appendChild(line);
    }
  }

  // ---- メニュー ----

  menu(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('menu');
    p.appendChild(el('h2', '', '一時停止'));
    p.appendChild(this.optionList([
      { label: '再開する', action: () => this.closeModal() },
      { label: '世界の年代記', action: () => this.chronicle(g) },
      { label: '装備と持ち物', note: '［I］', disabled: g.body.dead, action: () => this.gearMenu(g) },
      ...(this.onPhoto ? [{ label: '写真モード', note: '（P でも入る・戻る）', action: () => { this.closeModal(); this.onPhoto?.(); } }] : []),
      { label: '遊び方', action: () => this.howto(false, () => this.menu(g)) },
      { label: '設定', action: () => this.settings(g) },
    ], 0));
    const home = g.home;
    const living = g.settlements.filter((s) => !s.fallen && !s.holy).length; // 聖都は落ちないので数えない（灯が消えた知らせと食い違わないように）
    // 家のない主人公（住んでいた集落が落ちた・流れ着いた。§30）。
    const where = Hero.housed(g) ? `${home.name}　${home.raidsSurvived}夜を越えた` : '家はない（流れ者）';
    p.appendChild(el('div', 'hint small', `${where}　討った数 ${g.stats.killed}　生き残りの集落 ${living}${g.emptySince != null ? `（灯が消えて${g.clock.day - g.emptySince}日）` : ''}`));
  }

  gearMenu(g: Game, message = ''): void {
    const hero = Hero.heroOf(g);
    if (g.body.dead || !hero) return;
    this.mode = 'menu';
    const o = Eq.outfit(g, hero);
    const p = this.openPanel('equipment');
    const title = el('h2', '', '装備と持ち物');
    title.append(el('span', '', '荷の重さ　' + load(g) + ' / ' + carryMax(g)));
    p.append(title);
    const opts: DialogOption[] = [];
    const spare = Eq.spare(o);
    const itemRow = (item: Eq.Item, where: 'worn' | 'pack' | Drop, label: string): DialogOption => {
      const grip = Eq.gripLabel(item);
      return {
        label: (item === spare ? '［X］' : '') + label + (grip ? '（' + grip + '）' : ''),
        note: item.former ? item.former + 'の遺品' : undefined, desc: Eq.details(item),
        action: () => this.itemMenu(g, item, where),
      };
    };
    const both = Eq.activeOffhand(g) === 'both';
    for (const key of Object.keys(Eq.slots) as Eq.Slot[]) {
      const item = o.worn[key];
      const stowed = key === 'shield' && both;
      const label = Eq.slots[key] + '　' + (item ? Eq.nameOf(g, item) + (stowed ? '（使用不可）' : '') : '―');
      opts.push(item ? itemRow(item, 'worn', label) : { label, disabled: true, action: () => {} });
    }
    const split = opts.length;
    for (const res of RES_ORDER) {
      const n = g.body.carrying[res];
      if (n) opts.push({ label: RES_NAMES[res] + ' × ' + n, note: '（重さ ' + n * Eq.weights[res] + '）', disabled: Eq.busy(g),
        desc: '選ぶと、この種類の荷をまとめて足元に置く。',
        action: () => { Eq.setDown(g, res); this.gearMenu(g, RES_NAMES[res] + 'を置いた。'); } });
    }
    const items = (list: Eq.Item[], drop?: Drop) => {
      for (const i of list) if (i.type !== 'arrow') opts.push(itemRow(i, drop ?? 'pack', Eq.nameOf(g, i)));
      const n = Eq.arrowCount(list);
      if (n) opts.push({ label: '矢 × ' + n, note: '（重さ ' + n + '）', disabled: Eq.busy(g),
        desc: drop ? '持てるだけ矢を拾う。' : '選ぶと、矢をまとめて足元に置く。',
        action: () => this.gearMenu(g, Eq.moveArrows(g, drop)) });
    };
    items(o.pack);
    const floor = opts.length;
    for (const d of g.drops) {
      if (!Eq.nearby(g, d)) continue;
      if (d.bag) opts.push(itemRow(d.bag, d, Eq.nameOf(g, d.bag)));
      items(d.items ?? [], d);
      const contents = RES_ORDER.filter(r => d.load[r]).map(r => RES_NAMES[r] + ' ' + d.load[r]);
      if (contents.length) opts.push({ label: '荷を拾う', note: contents.join('・'), disabled: Eq.busy(g),
        action: () => this.gearMenu(g, pickDrop(g, d.id, true)) });
    }
    opts.push({ label: '閉じる', action: () => this.closeModal() });
    const list = this.optionList(opts, opts.findIndex(x => !x.disabled));
    const rows = Array.from(list.children);
    const grid = el('div', 'gear-grid');
    const column = (label: string, first: number, last: number) => {
      const col = el('div', 'gear-col');
      col.append(el('h4', '', label), ...rows.slice(first, last));
      if (first === last) col.append(el('div', 'small', 'なし'));
      grid.append(col);
    };
    column('身に着けている物', 0, split);
    column(Eq.contentsHeading(o.worn.back), split, floor);
    column('足元', floor, opts.length - 1);
    list.prepend(grid);
    p.append(list, el('div', 'gear-msg small', message || (Eq.busy(g) ? '今は持ち替えられない。' : '品を選んで操作　　上下で選択　F で決定　I で閉じる')));
  }

  private itemMenu(g: Game, item: Eq.Item, where: 'worn' | 'pack' | Drop): void {
    const p = this.openPanel('equipment item');
    const slot = Eq.definition(item).slot;
    if (!slot) return;
    p.append(el('h2', '', Eq.nameOf(g, item)), el('p', '', Eq.slots[slot]), el('p', 'small', Eq.details(item)));
    if (Eq.handsRequired(item) === 2) p.append(el('p', 'small', '盾と松明は使えない。片手武器に戻すと、また使える。'));
    if (slot === 'shield' && Eq.activeOffhand(g) === 'both') p.append(el('p', 'small', '両手武器を使う間は盾の効果もなくなる。'));
    const opts: DialogOption[] = [];
    const add = (label: string, act: () => string) => opts.push({ label, disabled: Eq.busy(g), action: () => this.gearMenu(g, act()) });
    if (typeof where !== 'string') add('拾う', () => Eq.take(g, where, item));
    else {
      if (where === 'pack') {
        add('装備する', () => Eq.switchItem(g, item, 'wear'));
        if (slot === 'sword' && Eq.spare(Hero.heroOf(g)?.outfit) !== item) add('予備にする［X］', () => Eq.readyWeapon(g, item));
      } else add('外してしまう', () => Eq.switchItem(g, slot, 'remove'));
      if (!item.chapel) add(where === 'worn' && slot === 'back' ? '中身ごと下ろす' : '足元に置く', () => Eq.switchItem(g, where === 'worn' ? slot : item, 'drop'));
    }
    opts.push({ label: '戻る', action: () => this.gearMenu(g) });
    p.append(this.optionList(opts, 0));
  }

  chronicle(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('chronicle');
    p.appendChild(el('h2', '', '世界の年代記'));
    const box = el('div', 'chron parch');
    const items = g.chronicle.slice().reverse();
    if (!items.length) box.appendChild(el('p', '', 'まだ何も記されていない。'));
    // 年ごとに見出し（紀年・年の名前・終わった年は出来事の名前。§27）。
    let era: number | null = null;
    for (const e of items) {
      const y = eraOf(g.cal, e.day);
      if (y !== era) { era = y; box.appendChild(el('div', 'nb-head small', yearLabel(g, y))); }
      const line = el('div', `chron-line ${e.kind}`);
      line.append(el('span', 'd small', `${e.day}日目`), el('span', '', e.text));
      box.appendChild(line);
    }
    p.appendChild(box);
    p.appendChild(this.optionList([{ label: '戻る', action: () => this.menu(g) }], 0));
  }

  /**
   * 設定。一行に名前と今の値を並べ、その行で値を変える（設計書 §9）。決定で切り替え、音量は ←→ か目盛りを押して上げ下げする。
   */
  settings(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('settings');
    p.appendChild(el('h2', '', '設定'));
    const steps = 10;
    // 音量の行（10 段の目盛り）。目盛りの一段目をもう一度押すと 0（切る）。
    const volOpt = (label: string, get: () => number, set: (v: number) => void, desc?: string): DialogOption => {
      const vol = el('div', 'vol');
      const paint = () => Array.from(vol.children).forEach((c, i) => c.classList.toggle('on', i < Math.round(get() * steps)));
      for (let i = 0; i < steps; i++) {
        const b = el('i');
        b.onclick = (e) => {
          e.stopPropagation();
          set((i + 1) / steps === get() && i === 0 ? 0 : (i + 1) / steps);
          paint();
        };
        vol.appendChild(b);
      }
      paint();
      return {
        label,
        value: vol,
        desc,
        action: () => {},
        adjust: (d) => {
          const v = Math.max(0, Math.min(1, Math.round((get() + d / steps) * steps) / steps));
          if (v === get()) return;
          set(v);
          paint();
          this.onSound?.('select');
        },
      };
    };
    // 決定で値を切り替える行。開き直さずに、その場で値の表示だけを書き換える。
    const toggle = (label: string, show: () => string, flip: () => void, desc?: string): DialogOption => {
      const v = el('span', '', show());
      return { label, value: v, desc, action: () => { flip(); v.textContent = show(); } };
    };
    const opts: DialogOption[] = [
      volOpt('音量', () => this.volume, (v) => { this.volume = v; this.onVolume?.(v); }),
      volOpt('音楽', () => this.musicVolume, (v) => { this.musicVolume = v; this.onMusicVolume?.(v); }, 'いちばん小さくすると切る'),
      toggle('画面エフェクト', () => this.fxLevel === 'high' ? '高' : '低（軽くする）', () => {
        this.fxLevel = this.fxLevel === 'high' ? 'low' : 'high';
        this.onFx?.(this.fxLevel);
      }, '光・にじみ・箱庭のぼかし・霧'),
      toggle('fps の表示', () => (this.showFps ? '表示する' : '表示しない'), () => { this.showFps = !this.showFps; this.onFps?.(this.showFps); }),
      toggle('住民の助言', () => (this.tipsOn ? '表示する' : '表示しない'), () => { this.tipsOn = !this.tipsOn; this.onTips?.(this.tipsOn); }, '初めての場面で教わる'),
      // 説明は、送っている中身と食い違わないよう、記録の種類を足したら一緒に直す（設計書 §43）。
      toggle('動作レポート', () => (this.reportOn ? '送る' : '送らない'), () => { this.reportOn = !this.reportOn; this.onReport?.(this.reportOn); },
        '動作が重くなった時の様子を開発者に送ります。名前や遊んだ内容は送りません'),
      { label: 'クレジット', note: '（音源とフォント）', action: () => this.credits(g) },
      {
        label: '新しい世界を始める',
        action: () => this.dialog('新しい世界', ['いまの世界は失われる。集落も、住民も、年代記も。', '本当に始めるか。'], [
          { label: '始める', action: () => { this.mode = 'none'; this.onNewWorld?.(); } },
          { label: 'やめる', action: () => this.settings(g) },
        ]),
      },
      { label: '戻る', action: () => this.menu(g) },
    ];
    p.appendChild(this.optionList(opts, -1));
  }

  /** クレジット：借りた音源とフォントの作者とライセンス（設計書 §35。出どころの詳しいことは src/assets の LICENSE.md）。 */
  private credits(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('settings credits');
    p.appendChild(el('h2', '', 'クレジット'));
    const box = el('div', 'story parch');
    // どの項目も同じ形：一行目に名前とライセンス（右寄せ）、二行目に中身か作者を短く。
    const sections: [string, [string, string, string][]][] = [
      ['音楽', [
        ['Versilian Studios Chamber Library', 'CC0', 'ハープ・リコーダー・オルガン'],
        ['VSCO 2 Community Edition', 'CC0', 'チェロ・ヴィオラ'],
      ]],
      ['環境音', [
        ['Rain (loopable)', 'CC0', '雨・Ylmir'],
      ]],
      ['フォント', [
        ['JFドット東雲明朝14', 'パブリックドメイン', '東雲ビットマップフォント・自家製フォント工房'],
        ['JFドットk12x10', 'パブリックドメイン', 'ぞろよし・自家製フォント工房'],
        ['美咲明朝', '自由に利用可', 'Num Kadoma'],
        ['Cinzel Decorative', 'SIL OFL 1.1', 'Natanael Gama'],
      ]],
    ];
    for (const [head, rows] of sections) {
      box.appendChild(el('h4', 'credit-head', head));
      for (const [name, license, what] of rows) {
        const r = el('div', 'credit');
        const top = el('div', 'credit-top');
        top.append(el('span', 'credit-name', name), el('span', 'credit-lic small', license));
        r.append(top, el('div', 'small', what));
        box.appendChild(r);
      }
    }
    p.appendChild(box);
    p.appendChild(this.optionList([{ label: '戻る', action: () => this.settings(g) }], 0));
  }

  /** 遊び方。first でなければメニューから開いたので、「戻る」はメニューへ（onStart にメニューを開き直す関数を渡す）。 */
  howto(first: boolean, onStart?: () => void): void {
    this.mode = first ? 'intro' : 'menu';
    const p = this.openPanel('howto');
    p.appendChild(makeLogo());
    p.appendChild(el('div', 'subtitle small', '― 灰の世に生まれ、灰に還る ―'));
    const story = el('div', 'story parch');
    for (const t of [
      '死者が起き上がり、国は滅んだ。焼け残った聖堂のまわりに、生き残りたちが身を寄せている。',
      'あなたは、この世界に生まれた一人。どこの誰として生まれるかは、選べない。',
      '畑を耕しても、旅に出ても、聖堂で誓いを立てて騎士になってもいい。あなたが倒れても、世は続く。次は、子か、縁者か、見知らぬ誰かとして。',
    ]) story.appendChild(el('p', '', t));
    if (this.worldIntro) story.appendChild(el('p', '', this.worldIntro));
    p.appendChild(story);
    const keys = el('div', 'keys');
    const rows: [string, string][] = [
      ['WASD', '歩く'], ['左クリック', '攻撃・長押しで弓を引く'], ['右クリック', '防御・弓を下ろす'], ['Space', '身をかわす'],
      ['F', '調べる・話す・働く'], ['R', '盾と松明'], ['X', '予備の武器と持ち替える'], ['I', '装備と持ち物'], ['Q / E', 'カメラを回す'], ['ホイール', 'ズーム'],
      ['Tab', '手帳（あなた・住民…）'], ['P', '写真モード（画面の文字を消す）'], ['Esc', 'メニュー'],
    ];
    for (const [k, v] of rows) {
      const r = el('div', 'key-row');
      r.append(el('span', 'key', k), el('span', '', v));
      keys.appendChild(r);
    }
    p.appendChild(keys);
    p.appendChild(el('div', 'howto-more small', '詳しいことは、住民手帳（Tab）の最後のページ「手引き」に。'));
    const row = el('div', 'start-row');
    row.appendChild(this.optionList([{
      label: first ? '生まれる' : '戻る',
      action: () => {
        if (first) {
          this.mode = 'none';
          this.modal.innerHTML = '';
          this.modal.classList.remove('open');
          this.opts = [];
          onStart?.();
        } else if (onStart) onStart();
        else this.closeModal();
      },
    }], 0));
    p.appendChild(row);
  }

  // ---- 生まれ（設計書 §26 A・B） ----

  /**
   * 生まれの候補を選ぶ（§26 A）。一覧で一人ずつ選び、選んでいる人の集落の様子・家族・務め・伸びやすい技を下に出す。
   * 引き直しはない。back があれば「戻る」を並べる（続ける人の一覧から来た時）。
   */
  chooseBirth(cands: Cands.Candidate[], onPick: (c: Cands.Candidate) => void, back?: () => void): void {
    this.mode = 'intro';
    const p = this.openPanel('howto birth choose');
    p.appendChild(el('h1', 'title', '生まれ'));
    p.appendChild(el('div', 'subtitle small', '― 誰として生まれるか ―'));
    const card = el('div', 'story parch cand');
    const show = (c: Cands.Candidate | null) => {
      card.innerHTML = '';
      if (!c) { card.append(el('p', 'note', '候補を選ばずに、続ける人の一覧へ戻る。')); return; }
      const d = c.card;
      const rare = d.rarity === 'rare' ? '・まれな生まれ' : d.rarity === 'uncommon' ? '・やや珍しい生まれ' : '';
      const row = (head: string, text: string) => {
        const l = el('p', 'cand-row');
        l.append(el('span', 'small cand-head', head), el('span', '', text));
        card.append(l);
      };
      row('向き', `${Cands.LEAN_NAMES[c.lean]}`);
      row('生まれ', `${d.birth}（始まりは${d.hard}）${rare}`);
      row('務め', d.job);
      row('集落', `${d.place}。${d.defense}${d.taint}。`);
      row('家族', d.family.join('・') || '身寄りはない');
      row('伸びやすい技', d.apt.join('・') || 'とくにない');
      if (c.mark) card.append(el('p', 'note', 'はじめての人向け：昼の仕事から覚えられ、夜は柵と騎士に守られている。'));
    };
    const opts: DialogOption[] = cands.map((c) => ({
      label: `${c.card.name}　${c.card.age}歳・${c.card.sex === 'm' ? '男' : '女'}`,
      note: `　${c.card.birth}・${c.card.place}${c.mark ? '　〔はじめての人向け〕' : ''}`,
      onFocus: () => show(c),
      action: () => onPick(c),
    }));
    if (back) opts.push({ label: '戻る', note: '　（続ける人の一覧へ）', onFocus: () => show(null), action: back });
    p.appendChild(this.optionList(opts, Math.max(0, cands.findIndex((c) => c.mark))));
    p.appendChild(card);
    p.appendChild(el('div', 'hint small', 'W/S：選択　F/Space：決定'));
  }

  /** 生まれた場面：土地・集落・家族・生まれた時を一枚で。続けて、これまでの歩みを辿る。 */
  birth(g: Game, onStart: () => void): void {
    const r = Hero.heroOf(g);
    if (!r) { onStart(); return; }
    this.mode = 'intro';
    const p = this.openPanel('howto birth');
    const scene = Birth.birthScene(g, r);
    p.appendChild(el('h1', 'title', '生まれ'));
    p.appendChild(el('div', 'subtitle small', `― ${scene.title} ―`));
    const story = el('div', 'story parch');
    const typed: { el: HTMLElement; text: string }[] = [];
    for (const t of scene.lines) {
      const para = el('p', t.startsWith('（') ? 'note' : '');
      typed.push({ el: para, text: t });
      story.appendChild(para);
    }
    p.appendChild(story);
    const row = el('div', 'start-row');
    const young = Birth.memories(g, r);
    row.appendChild(this.optionList([young.length
      ? { label: 'これまでを辿る', action: () => this.toMemories(g, onStart) }
      : { label: '今日を生きる', action: () => this.startLife(onStart) }], 0));
    p.appendChild(row);
    this.startTyping(typed);
  }

  /**
   * 続ける人のこれまで（§33 の 31・C3）：生まれのくじの誰かでなくても（子・縁者・同じ集落の誰か）、
   * その人が今までどう生きてきたかを、年代記から組み立てて見せてから始める。
   */
  memoryScreen(g: Game, onStart: () => void): void {
    const r = Hero.heroOf(g);
    if (!r || !Birth.memories(g, r).length) { onStart(); return; }
    this.toMemories(g, onStart);
  }

  /** これまでを見せる：早送りの景色で（main が受け持つ）。景色を出せない時（テストのツールなど）は羊皮紙のページで。 */
  private toMemories(g: Game, onStart: () => void): void {
    if (!this.onMemories) { this.childhoodScreen(g, onStart); return; }
    this.modal.innerHTML = '';
    this.modal.classList.remove('open');
    this.opts = [];
    this.mode = 'intro';
    this.onMemories(onStart);
  }

  /** これまでの早送りの景色を始める（§33 の 31）。人生の間の早送りと同じ並べ方で、画面上部の暦も隠し、景色の中の年を見出しに出す。 */
  memoryLapse(): void {
    this.mode = 'intro';
    this.root.classList.add('lapsing', 'remembering');
    this.lapseLines.innerHTML = '';
    this.lapseHead.textContent = '';
    this.lapseHint.innerHTML = '';
    const skip = el('span', 'lapse-skip', '飛ばす');
    skip.addEventListener('click', () => this.onLapseSkip?.());
    this.lapseHint.append(el('span', '', 'Space 長押し：速く　Enter：'), skip);
  }

  /** 景色の中の年（「大崩れの二年前・春　七つ」）。 */
  memoryHead(era: number, season: number, age: number): void {
    const text = `${eraText(era, kanjiNum)}・${SEASON_NAMES[season]}　${age < 1 ? '生まれた年' : age < 10 ? `${kanjiNum(age)}つ` : `${kanjiNum(age)}歳`}`;
    if (this.lapseHead.textContent !== text) this.lapseHead.textContent = text;
  }

  /** 文字を打つ動き（ui.update を呼ばない場面で進める）。 */
  typingTick(dt: number): void {
    this.updateTyping(dt);
  }

  /** 思い出の行を重ねる（行の先頭は「七つの年」）。 */
  memoryLines(lines: Birth.StoryLine[]): void {
    for (const l of lines) {
      const line = el('div', 'lapse-line');
      line.append(el('span', 'd', ageYear(l.age)), el('span', '', l.text));
      this.lapseLines.appendChild(line);
    }
    // ふだんは新しい 5 行だけ。飛ばした時などに一度に出た行は、すべて読めるように残す。
    const keep = Math.max(5, lines.length);
    while (this.lapseLines.children.length > keep) this.lapseLines.firstChild!.remove();
  }

  /** いちばん古い記憶の問い（§26 K）。景色を止めて聞き、答えたら続ける。閉じて逃げられないようにする。 */
  memoryAsk(g: Game, onAnswered: () => void): void {
    const r = Hero.heroOf(g);
    if (!r) { onAnswered(); return; }
    const q = Milestones.memoryQuestion(g, r);
    // 速めるために押していた Space では答えない（main.ts）ので、案内も F/Enter に。
    this.ask('五つの年', [q.q], q.choices.map((c, i) => ({
      label: c.label,
      note: c.skill ? `　（${Skills.SKILL_NAMES[c.skill]}が伸びやすい）` : '',
      action: () => {
        Milestones.answer(g, r, q, i);
        this.modal.innerHTML = '';
        this.modal.classList.remove('open');
        this.opts = [];
        this.mode = 'intro';
        onAnswered();
      },
    })), 0, 'W/S：選択　F/Enter：決定');
    // 取り消せない問いなので、開いた直後は選べなくする（速めたり飛ばしたりするために続けて押した手で答えないように。キーもクリックも）。
    const opts = this.opts;
    for (const o of opts) { o.opt.disabled = true; o.el.classList.add('disabled'); }
    setTimeout(() => {
      for (const o of opts) { o.opt.disabled = false; o.el.classList.remove('disabled'); }
    }, Memory.ASK_GUARD_MS);
  }

  /** これまでの早送りを終えて、遊び始める。 */
  memoryEnd(onStart: () => void): void {
    this.root.classList.remove('lapsing', 'remembering');
    this.lapseLines.innerHTML = '';
    this.lapseHead.textContent = '';
    this.startLife(onStart);
  }

  /** これまで：生まれてから今の年まで、本当に起きたことを年ごとに。5 歳の問いを挟む（§26 K）。 */
  private childhoodScreen(g: Game, onStart: () => void, answered = false): void {
    const r = Hero.heroOf(g)!;
    this.mode = 'intro';
    const p = this.openPanel('howto birth');
    p.appendChild(el('h1', 'title', 'これまで'));
    const box = el('div', 'chron parch');
    const lines = Birth.memories(g, r);
    // 5 歳の問いに答えていない人だけ、5 歳の前で一度止める。
    const asked = Milestones.rememberedOldest(r);
    const upto = answered || asked ? lines : lines.filter((l) => l.age < 5);
    const typed: { el: HTMLElement; text: string }[] = [];
    for (const l of upto) {
      const line = el('div', 'chron-line info');
      const tx = el('span', '');
      line.append(el('span', 'd small', `${l.age}歳`), tx);
      typed.push({ el: tx, text: l.text });
      box.appendChild(line);
    }
    p.appendChild(box);
    const row = el('div', 'start-row');
    if (!answered && !asked && r.age >= 5) {
      const q = Milestones.memoryQuestion(g, r);
      p.appendChild(el('p', 'center', `五つの年。${q.q}`));
      row.appendChild(this.optionList(q.choices.map((c, i) => ({ label: c.label, action: () => { Milestones.answer(g, r, q, i); this.childhoodScreen(g, onStart, true); } })), 0));
    } else {
      row.appendChild(this.optionList([{ label: '今日を生きる', action: () => this.startLife(onStart) }], 0));
    }
    p.appendChild(row);
    this.startTyping(typed);
  }

  /** 振り返りなど、閉じられない画面を閉じる。 */
  startLifeQuiet(): void {
    this.mode = 'none';
    this.modal.innerHTML = '';
    this.modal.classList.remove('open');
    this.opts = [];
  }

  private startLife(onStart: () => void): void {
    this.mode = 'none';
    this.modal.innerHTML = '';
    this.modal.classList.remove('open');
    this.opts = [];
    onStart();
  }

  // ---- 生まれの問いと分かれ道（設計書 §26 K） ----

  /**
   * まだ答えていない生まれの問い。古い記憶はこれまでの早送りの中で聞くので、ここに来るのは早送りの無かった人だけ。
   * 何のために生きるかは、今の年に着いた所で聞く。15 歳で始まった人生は、成人の日の場面で聞き、続けて分かれ道。
   */
  birthQuestion(g: Game, id: Milestones.QuestionId, onDone: () => void): void {
    const r = Hero.heroOf(g);
    if (!r) { onDone(); return; }
    if (id === 'memory') {
      const q = Milestones.memoryQuestion(g, r);
      this.ask('いちばん古い記憶', [q.q], q.choices.map((c, i) => ({
        label: c.label,
        note: c.skill ? `　（${Skills.SKILL_NAMES[c.skill]}が伸びやすい）` : '',
        action: () => { Milestones.answer(g, r, q, i); this.startLifeQuiet(); onDone(); },
      })), 0);
      return;
    }
    const q = Milestones.purposeQuestion(g, r);
    const adult = Milestones.startsAtAdulthood(r);
    const body = adult ? [...Milestones.comingOfAge(g, r), q.q] : [`${r.name}、${Math.floor(r.age)}歳。`, q.q];
    this.ask(adult ? '成人の日' : '今日を生きる前に', body, q.choices.map((c, i) => ({
      label: c.label,
      note: `　（${Milestones.giftNote(g, r, c.gift!)}）`,
      action: () => {
        const text = Milestones.answer(g, r, q, i);
        if (text) this.toast(text);
        if (adult && !Hero.sworn(g)) this.pathChoice(g, onDone);
        else { this.startLifeQuiet(); onDone(); }
      },
    })), 0);
  }


  /** 15 歳の分かれ道：家の仕事を継ぐ・別の務め・旅に出る・修道院に入る。 */
  pathChoice(g: Game, onDone: () => void): void {
    const r = Hero.heroOf(g)!;
    const body = ['大人になった。これから、何をして生きていくか。', '（務めは、あとで掲示板からも変えられる。）'];
    this.ask('分かれ道', body, Events.pathChoices(g, r).map((c) => ({
      label: c.label,
      note: `　${c.note}`,
      action: () => {
        Events.choosePath(g, r, c);
        // 務めを選ぶ画面も、選ぶまで閉じられない（分かれ道はもう選んだので、戻れない）。
        if (c.path === 'other') { jobBoard(g, this, () => { this.startLifeQuiet(); onDone(); }); return; }
        this.startLifeQuiet();
        this.toast(`${r.name}は${JOB_NAMES[r.job] || '村人'}として生きることにした。`);
        onDone();
      },
    })), 0);
  }

  /** 感染した家族を匿うか（§26 K）。 */
  hideChoice(g: Game, rid: number, onDone: () => void): void {
    const o = g.resident(rid);
    const r = Hero.heroOf(g);
    if (!o || !r || !o.alive || o.infectedDay == null) { onDone(); return; }
    const s = g.settlement(o.sid);
    this.ask('皆の目', [
      `${s?.name ?? ''}の住民たちが言う。薬草はもうない。感染した${o.name}を、柵の外の小屋へ移せ、と。`,
      `匿えば家族のそばに置けるが、同じ家の誰かに移るおそれがある。皆にも、しばらく怖がられる。外へ出せば、${o.name}は夜を一人で越えねばならない。`,
      `（${o.name}は${Funeral.infectionLeft(g, o) <= 1 ? '今日の夕暮れに死ぬ' : `あと${Funeral.infectionLeft(g, o)}日`}。薬草があれば治る。）`,
    ], [
      { label: `${o.name}を匿う`, action: () => { Events.hide(g, o, true); this.startLifeQuiet(); onDone(); } },
      { label: '外の小屋へ出す', action: () => { Events.exile(g, o); this.startLifeQuiet(); onDone(); } },
    ], 0);
  }

  // ---- 結婚の申し出（設計書 §26 B・§33 の 25） ----

  /** 結婚の申し出：受けるか、断るか。正解のない選択。 */
  proposalChoice(g: Game, onDone: () => void): void {
    const o = Events.pendingProposal(g);
    if (!o) { onDone(); return; }
    const s = g.settlement(o.sid);
    const body = [`${o.name}（${Math.floor(o.age)}歳・${personLabel(o.age, o.job, o.sex, o.role)}）が、連れ合いにと申し出てきた。`];
    if (s) body.push(`（結ばれれば、${s.name}のひとつ屋根の下で暮らす。守るものが増える。）`);
    this.ask('申し出', body, [
      { label: `${o.name}と結ばれる`, action: () => { Events.answerProposal(g, true); this.startLifeQuiet(); onDone(); } },
      { label: '断る', action: () => { Events.answerProposal(g, false); this.startLifeQuiet(); onDone(); } },
    ], 0);
  }

  // ---- 一生の振り返り（設計書 §26 C） ----

  /** 一生の振り返り：点数はつけず、歩んだ道・家族・問いと答え・技・珍しい経歴・同じ季節の子。続けて、誰として続けるかを選ぶ。 */
  lifeReview(g: Game, onPick: (s: Review.Successor) => void, onFlow: () => void): void {
    const over = g.lifeOver;
    const r = over ? g.resident(over.rid) : undefined;
    if (!r) return;
    // 人生と人生の間の時をもう流し終えていれば（ロードし直した時）、続ける人を選ぶ所から（§33 の 20）。
    if (g.life.interlude?.done) { this.successorList(g, onPick, onFlow, g.life.interlude.done); return; }
    this.mode = 'intro';
    const p = this.openPanel('notebook review');
    const rv = Review.review(g, r);
    p.appendChild(el('h2', '', `一生　― ${rv.name}`));
    const box = el('div', 'chron parch');
    const sec = (head: string) => box.appendChild(el('div', 'nb-head small', head));
    const line = (d: string, text: string, cls = 'info') => {
      const l = el('div', `chron-line ${cls}`);
      l.append(el('span', 'd small', d), el('span', '', text));
      box.appendChild(l);
    };
    line('', rv.head, 'good');
    line('', rv.born);
    line('', rv.death, 'death');
    sec('歩んだ道');
    for (const n of rv.path) line(n.age != null ? `${n.age}歳` : `${n.day}日目`, n.text);
    if (rv.answers.length) {
      sec('問いと答え');
      for (const a of rv.answers) line(`${a.age}歳`, `${a.q}――${a.a}`);
    }
    sec('家族');
    for (const f of rv.family) line('', f);
    if (rv.skills.length) { sec('身についた技'); line('', rv.skills.join('・')); }
    if (rv.titles.length) {
      sec('珍しい経歴');
      for (const t of rv.titles) line(Review.nthText(t.nth), t.text, t.nth <= 1 ? 'good' : 'info');
    }
    if (rv.peers.length) {
      sec('同じ季節に生まれた者');
      for (const t of rv.peers) line('', t);
    }
    p.appendChild(box);
    p.appendChild(el('p', 'center small', '世界は続く。'));
    // 時を流す（ふつう）か、すぐに続けるか（§33 の 20）。
    const opts: DialogOption[] = [
      { label: '時を流す', note: '　（何年かが過ぎた後の世界で、続ける人を選ぶ）', action: onFlow },
      { label: '時を流さず、すぐに続ける', note: '　（いまの顔ぶれから、続ける人を選ぶ）', action: () => this.successorList(g, onPick, onFlow, null) },
      this.closeWorldOption(g, () => this.lifeReview(g, onPick, onFlow)),
    ];
    p.appendChild(this.optionList(opts, 0));
    p.appendChild(el('div', 'hint small', 'W/S：選択　F/Space：決定'));
  }

  /** 「この世界を閉じる」の選び（確かめてから閉じる）。 */
  private closeWorldOption(g: Game, back: () => void): DialogOption {
    return {
      label: 'この世界を閉じる',
      note: '　（人物の記録を一人選んで、新しい世界へ）',
      action: () => {
        // 一生の終わりの間、main は 'dialog' のウィンドウを閉じて振り返りを開き直すので、振り返りと同じ閉じられないウィンドウにする（戻るのは「やめる」で）。
        this.ask('この世界を閉じる', ['この世界の集落も、住民も、年代記も、もう見ることはない。', '本当に閉じるか。'], [
          { label: '閉じる', action: () => { this.mode = 'none'; this.closeWorld(g); } },
          { label: 'やめる', action: back },
        ], -1);
      },
    };
  }

  /** 続ける人を選ぶ。時を流した後なら、「◯年後……」の結び（家族の消息・集落・世界）を先に見せる（§33 の 7・20）。 */
  successorList(g: Game, onPick: (s: Review.Successor) => void, onFlow: () => void, after: Flow.InterludeResult | null): void {
    const r = g.resident(g.lifeOver?.rid ?? null);
    if (!r) return;
    this.mode = 'intro';
    const p = this.openPanel('notebook review');
    p.appendChild(el('h2', '', after ? after.title : '誰として続けるか'));
    if (after) {
      const box = el('div', 'chron parch');
      for (const t of after.lines) {
        const l = el('div', `chron-line ${t.includes('死んだ') || t.includes('落ちた') ? 'death' : 'info'}`);
        l.append(el('span', 'd small', ''), el('span', '', t));
        box.appendChild(l);
      }
      p.appendChild(box);
    }
    p.appendChild(el('p', 'center small', '世界は続く。誰として、この先を生きるか。'));
    // 生まれを選ぶ誰か：候補の画面を開く（戻ると、この一覧へ。§26 C）。
    const open = (c: Review.Successor) => c.kind === 'lottery'
      ? this.chooseBirth(Birth.laterCandidates(g), (cand) => onPick({ ...c, cand }), () => this.successorList(g, onPick, onFlow, after))
      : onPick(c);
    const opts: DialogOption[] = Review.successors(g, r).map((c) => ({ label: c.label, note: `　${c.note}`, action: () => open(c) }));
    // すぐに続ける時は、振り返りに戻って時を流すこともできる。
    if (!after) opts.push({ label: '戻る', note: '　（振り返りへ）', action: () => this.lifeReview(g, onPick, onFlow) });
    opts.push(this.closeWorldOption(g, () => this.successorList(g, onPick, onFlow, after)));
    p.appendChild(this.optionList(opts, 0));
    p.appendChild(el('div', 'hint small', 'W/S：選択　F/Space：決定'));
  }

  /**
   * 人生と人生の間の早送りの景色を始める（§33 の 32）。景色を隠さないようページは開かず、画面の下に年代記の行を重ね、
   * 下の欄・記録・地図を隠す（亡くなった人の欄も消える）。画面上部の暦は残す。
   */
  timelapse(): void {
    // 振り返りのページを閉じる（intro の間は closeModal が閉じないので、ここで直に）。
    this.modal.innerHTML = '';
    this.modal.classList.remove('open');
    this.opts = [];
    this.mode = 'intro';
    this.root.classList.add('lapsing');
    this.lapseLines.innerHTML = '';
    this.flowShown = 0;
    this.lapseHint.innerHTML = '';
    const skip = el('span', 'lapse-skip', '飛ばす');
    skip.addEventListener('click', () => this.onLapseSkip?.());
    this.lapseHint.append(el('span', '', 'Space 長押し：速く　Enter：'), skip);
  }

  /** 早送りの間、毎フレーム呼ぶ：新しく流れた行を足す。大きな出来事の行が来たら、その種類を返す（ゆっくりにするため）。 */
  timelapseTick(g: Game): Flow.FlowLine['big'] | null {
    const f = g.flowing;
    if (!f) return null;
    let big: Flow.FlowLine['big'] | null = null;
    // 古い行は前から捨てられるので、配列の位置ではなく、流れ始めてからの通し番号で数える。
    this.flowShown = Math.max(this.flowShown, f.dropped);
    for (; this.flowShown < f.dropped + f.lines.length; this.flowShown++) {
      const e = f.lines[this.flowShown - f.dropped];
      const l = el('div', `lapse-line${e.big ? ` big ${e.big}` : ''}`);
      l.append(el('span', 'd', `${eraOf(g.cal, e.day)}年${seasonName(g.cal, e.day)}`), el('span', '', e.text));
      this.lapseLines.appendChild(l);
      if (e.big && big !== 'death' && big !== 'fall') big = e.big;
    }
    while (this.lapseLines.children.length > 5) this.lapseLines.firstChild!.remove();
    return big;
  }

  /** 飛ばしている間の知らせ。 */
  timelapseSkipping(): void {
    this.lapseHint.textContent = '時を急いでいる……';
  }

  /** 早送りの景色を終える。 */
  timelapseEnd(): void {
    this.root.classList.remove('lapsing');
    this.lapseLines.innerHTML = '';
  }

  /** この世界を閉じる（§30：世界が閉じるのは、主人公が自分で選んだ時だけ）。人物の記録を一人選んで、新しい世界へ。 */
  closeWorld(g: Game): void {
    if (this.mode === 'closing') return;
    this.mode = 'closing';
    const p = this.openPanel('closing');
    p.appendChild(el('h1', 'title', '世界を閉じる'));
    p.appendChild(el('p', 'center', g.emptySince != null ? 'この世界の灯は、もう消えている。それでも世界は続く。だが、あなたはここで目を閉じる。' : 'この世界の灯は、まだ消えていない。だが、あなたはここで目を閉じる。'));
    p.appendChild(el('p', 'center small', `${g.clock.day}日目。${g.stats.killed}体の死者を討った。生まれた子は${g.stats.births}人、失った命は${g.stats.deaths}人。集落は${g.settlements.length}を数えた。`));
    // 人物の記録の引き継ぎ（設計書 §19）：最後まで生きていた人から一人を選ぶ。
    const cands = Records.endCandidates(g);
    const start = (r: Resident | undefined) => { Records.bequeath(g, r); this.mode = 'none'; this.onNewWorld?.(); };
    const opts: DialogOption[] = [];
    if (cands.length) {
      p.appendChild(el('p', 'center', '次の世界へ、誰の記録を引き継ぐか。選んだ人は、新しい世界に流れ者として現れる。'));
      for (const r of cands) opts.push({ label: r.name, note: `　${Records.personLine(r)}・${g.settlement(r.sid)?.name ?? '旅の空'}`, action: () => start(r) });
      opts.push({ label: '誰も引き継がずに始める', action: () => start(undefined) });
    } else {
      const legend = Records.legendCandidate(g);
      p.appendChild(el('p', 'center', legend ? `生き残った者はいない。${legend.name}の名が、新しい世界の言い伝えとして残る。` : '生き残った者はいない。'));
      opts.push({ label: '新しい世界を始める', action: () => start(legend) });
    }
    const row = el('div', 'start-row');
    row.appendChild(this.optionList(opts, 0));
    p.appendChild(row);
  }
}

/** 思い出の行の先頭（「七つの年」「十二の年」）。 */
function ageYear(a: number): string {
  if (a < 1) return '生まれた年';
  return a < 10 ? `${kanjiNum(a)}つの年` : `${kanjiNum(a)}の年`;
}
