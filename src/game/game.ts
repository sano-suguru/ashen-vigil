import { healing, smokeHeal } from './skill-measures';
import { keepPoint, type GuardPoint } from './spear';
import { beginDuel, defeat, type Duel } from './duel';
import type { Fall } from './return-trip';
import { grantPoint } from './talents';
import { Survey } from './survey';
import { debrisOf } from './breakage';
import { REPOP_DAYS } from './residents';
import { passing, returned, type Sighting } from './roam';
import { advanceWatch, sideLamps, lampAt, LAMP_RADIUS, moveWatch } from './rites';
import { advanceBell, chimeHit, ringBell } from './chimes';
import { Relics } from './relics';
import { dropUnusedToggles, switchWeapon } from './learn';
import { fitOutfit, fitPair, type Outfit } from './outfits';
import { canShare, shareDose } from './warband';
import { fallen } from './accessories';
// 遊びの状態のすべてと、一更新の順番。描画・UI・音は、ここを読むだけにする。
// 同じシードと同じ操作なら同じ結果になる：乱数は rng、時刻は update の回数だけから進む。
import { freeFraction } from './ground-path';
import { advanceShot, guideShot, turnShot } from './shot-hit';
import { contact } from './shot-path';
import { crossWall, reflectShot, tickWires, type Hitch } from './ballistics';
import { sealed, virtueDodged, virtueFlask } from './virtues';
import { WINGS, WING_CUT } from '../world/gen/sites/wing';
import type { Errand } from './night/errand';
import { tickHunts, huntDown } from './hunting';
import { interceptAtCoffer } from './loosen';
import { GIANTS, standingRoom } from './giants';
import { Rng } from '../core/rng';
import { STEP } from '../core/ticks';
import { hypot as hypot_ } from '../core/math';
import { CELL, WORLD_W, WORLD_H } from './constants';
import type { Ally, AttackKit, Body, BuildKind, Drop, Family, Foe, Fx, Hero, Hit, Intent, Item, Keg, Mat, Mats, Omen, Orbit, Patch, Power, Shot, SkillSlot, SlotName, StatKey, Stats, Structure, Tell, Trap, Wound } from './types';
import { soothe } from './ailments';
import { OilFire } from './oil';
import { NO_INTENT } from './types';
import type { Zone, Portal, Prop, Spot } from '../world/zone';
import { circle, foeStrike, hitFoe, hurtHero, inShape, otherSide, strike, type Shape } from './combat';
import { computeStats, emptyStats, newHero, powerOf, updateHero } from './hero';
import { makeFoe, updateFoes, wakePack } from './foe-ai';
import { FOES, OMENS } from './foes';
import { Flow } from './flow';
import { SKILLS, type Cast, type Params, type Tag } from './skills';
import { familyOf, makeItem, materialsOf, rareFind, slotFor, SLOTS } from './gear';
import { xpNeed, LEVEL_CAP, HARDNESS, DEPTH, depthFactor, foeDmg, weaponPower } from './scale';
import { DAY_LEN, DUSK, HORDE_AT, MIDNIGHT, RECALL_TIME, reached, darkness } from './clock';
import { updateBase, paintStruct, rescale, BUILD_REACH } from './base';
import { planHorde, pressed, resolveAway, startHorde, updateHorde, type DefenseRecord, type Horde, type HordePlan } from './hordes';
import { buildZone, WORLD, LANDS, levelFor } from './places';
import { useSpot, usablePortal, onZoneEnter, rewardHorde, onBossDead, spotShown } from './spots';
import { mechOf, type Mech } from './mechanisms';
import { dropUnique } from './death';
import { claim, Company, type Departure } from './passages/company';
import { marshParty } from './passages/marsh';
import { highParty } from './passages/high';
import { cityParty } from './passages/city';
import { farmParty } from './passages/farm';
import { ORIGINS, type OriginId } from './origins';

const hypot = hypot_;
/** セーブの形が変わったら 1 上げる（開発中は、違う版のセーブを捨てる）。 */
export const SAVE_VERSION = 217;
const BIN = 64, REACH_PAD = 36, BW = Math.ceil(WORLD_W / BIN), BH = Math.ceil(WORLD_H / BIN);
// 同じ組を二度押さないため、右・左下・下・右下だけをこの順に見る。
const NEXT_BIN = [1,BW-1,BW,BW+1];
/** 主人公から遠い敵は動かさない（眠ったまま待つ）。 */
export const FOE_CAP = 130;

export const emptyMats = (): Mats => ({ wood: 0, stone: 0, iron: 0, dust: 0 });
/** 眠りから覚めた群れが戻るまでの日数。 */

export interface GameOpts { seed: number; origin?: OriginId; hard?: number; name?: string }
/** 画面に開いてほしい物（会話・鍛冶場・選択）。UI が読んで消す。 */
export type Ask = { kind: 'talk' | 'smith' | 'herbs' | 'trade' | 'build' | 'remains' | 'travel' | 'choice' | 'note' | 'ending' | 'lapse' | 'rest' | 'grave'; id: string; data?: string };

/** 角をよける時に試す横のずれ（近い順）。 */
const ROUND = [3, -3, 6, -6, 9, -9, 12, -12] as const;
export class Game {
  readonly seed: number;
  readonly rng: Rng;
  time = 40;
  day = 1;
  tick = 0;
  hard: number;
  /** クリア後の夜の深さ（0 は初回）。 */
  depth = 0;
  /** 弔いも宿しもせずに残した、名のある敵の亡骸（区画ごと）。離れても読み直しても残る。 */
  named: Record<string, { x: number; y: number; n: number }[]> = {};
  origin: OriginId;

  survey = new Survey();
  zone!: Zone;
  homeZone: Zone | null = null;
  /** 始めたゲームで分かった事・開けた物・倒した主。 */
  flags: Record<string, number> = {};
  sighting: Sighting | null = null;
  company?: Company;
  departures: Departure[] = [];
  /** 同時に倒れた「眠らぬ」が全員起きるまで、群れの番と報酬を保留する。 */
  waking = new Map<number, number>();
  /** 群れを片付けた日：区画 → 群れの番号 → 日。 */
  cleared: Record<string, Record<number, number>> = {};

  hero: Hero;
  level = 1;
  xp = 0;
  points = 0;
  stats: Stats = emptyStats();
  kit!: AttackKit;
  statFlags: Record<string, number> = {};
  params: (Params | null)[] = [];
  gear: Partial<Record<SlotName, Item>> = {};
  items: Item[] = [];
  outfits: (Outfit | null)[] = [];
  /** 記録、削除と読み込みの際に、支度に使う個体番号から引き直す。 */
  readonly reserved = new Set<number>();
  skillBar: (SkillSlot | null)[] = [null, null, null, null, null, null];
  /** 直近に持っていた時の武器の技。火・祈り・穢れは持ち替えをまたいで共通。 */
  weaponArts: Partial<Record<Family, Record<number, SkillSlot | null>>> = {};
  talents: Record<string, number> = {};
  /** 弔いで得た、消えない小さな力。 */
  rites: [StatKey, number][] = [];
  /** まだ装備に宿していない穢れ。 */
  taints: string[] = [];
  found = new Set<string>();
  relicGifts: Record<string, string[]> = {};
  /** 選んだ細工に目印を付ける。戦利品の抽選からは参照しない。 */
  wish: { id: string; unique?: string; pair?: string; family?: Family; slot?: Item['kind'] } | null = null;
  /** 倒した敵と、刃を交えた主について、直近の狩り場を一つだけ覚える。 */
  tracks: Record<string, string> = {};
  /** 持ち歩いている素材と、本拠地の素材。倒れると、持ち歩いている分だけを落とす。 */
  bag: Mats = emptyMats();
  store: Mats = emptyMats();
  lost: { zone: string; x: number; y: number; mats: Mats; dock?: boolean } | null = null;
  lastFall: Fall | null = null;

  foes: Foe[] = [];
  allies: Ally[] = [];
  shots: Shot[] = [];
  patches: Patch[] = [];
  tells: Tell[] = [];
  drops: Drop[] = [];
  bodies: Body[] = [];
  traps: Trap[] = [];
  kegs: Keg[] = [];
  lobs: { from?: number; x0: number; y0: number; z0?: number; x1: number; y1: number; t: number; dur: number; look: string; done: () => void }[] = [];
  orbs: Orbit[] = [];
  relics = new Relics();
  hitches: Hitch[] = [];
  wires: { x: number; y: number; bx: number; by: number; t: number; kit: AttackKit; supply?: Hit['supply'] }[] = [];
  stuck: { x: number; y: number; t: number; dir: number; shadow?: boolean }[] = [];
  braced?: GuardPoint;
  structs: Structure[] = [];
  /** 主人公が最後に自分で打った敵。従えた者はこれに向かう。 */
  focus = 0; focusT = 0;
  toggles: Record<string, { r: number; hit: Hit; hp: number; tick: number }> = {};
  parry: { t: number; f: () => void } | null = null;
  onWardBreak: (() => void) | null = null;
  /** 特別な効果が数えている物（倒した数、立ち止まった秒、賞金首）。保存しない。 */
  works: Record<string, number> = {};
  wisps: { x:number; y:number; t:number }[] = [];
  shocks: { x: number; y: number }[] = [];

  horde: Horde | null = null;
  plan: HordePlan | null = null;
  recentHordes: string[] = [];
  lastDefense: DefenseRecord | null = null;
  /** いま戦っている主。 */
  boss: Foe | null = null;
  duel?: Duel;

  /** 測る道具が、当たりを一つずつ聞く口。 */
  probe: ((f: Foe, h: Hit | null, dmg: number) => void) | null = null;
  tally = { kills: 0, dealt: 0, hurt: 0, deaths: 0, time: 0, bosses: 0, hordes: 0 };
  lastIntent: Intent = { ...NO_INTENT };
  readonly heroFlow = new Flow(false, 1100);
  readonly hordeFlow = new Flow(true, 60000);
  /** 合図の度に一枚だけ。誘われた者同士で道を共有する。 */
  readonly baitFlow = new Map<number, Flow>();
  trailTo(x: number, y: number): number {
    const k = this.zone.cellOf(x, y);
    if (!this.baitFlow.has(k)) {
      const flow = new Flow(false, 5200);
      const p = this.zone.near(x, y, 6);
      flow.begin(this.zone, p.x, p.y);
      this.baitFlow.set(k, flow);
    }
    return k;
  }
  private readonly events: Fx[] = [];
  /** 画面に出す短い知らせ。 */
  notes: { text: string; kind: string }[] = [];
  asks: Ask[] = [];
  private queue: { t: number; f: () => void; by?: Foe; held?: boolean }[] = [];
  private spans: { t: number; f: () => void }[] = [];
  private ids = 1;
  private spined = false;
  private readonly byNumber = new Uint32Array(1024);
  private readonly bins: Foe[][] = Array.from({ length: BW * BH }, () => []);
  private used: number[] = [];
  /** 使える物・道・話せる相手のうち、いちばん近い物。 */
  near: { spot?: Spot; portal?: Portal; drop?: Drop; struct?: Structure } | null = null;
  recall = 0;
  private flaskT = 0;
  /** 区画を移った（描画が作り直す合図）。 */
  zoneStamp = 0;
  over = false;
  /** この区画の仕掛け。 */
  private mech: Mech | undefined;
  /** 仕掛けの途中の様子（時間・波の数など。区画を出ると消える）。 */
  mechState: Record<string, number> = {};
  /** 走る荷車や流れる足場など、地形の中で位置の変わる物。 */
  movingProps: { x: number; y: number; z?: number; kind: string; v: number; dir: number; carried?: boolean }[] = [];
  /** 頼まれた相手を立たせた時の zoneStamp。倒れて起き上がるまでの間に、もう一人立たせない。 */
  readonly errands = new Map<string, Errand>();
  readonly stood: Record<string, number> = {};

  constructor(o: GameOpts) {
    this.seed = o.seed >>> 0; this.rng = new Rng(this.seed ^ 0x9e37); this.hard = o.hard ?? 1; this.origin = o.origin ?? 'knight';
    this.hero = newHero(0, 0);
    const org = ORIGINS[this.origin];
    for (const [base, slot] of org.gear) {
      const start = makeItem(this.rng, { level: 1, base, kind: SLOTS.find(s => s.slot === slot)!.kind, rank: 0, source: 'starter' });
      start.id = this.itemSeq++; start.seen = true;
      this.gear[slot] = start;
    }
    org.skills.forEach((id, i) => { this.skillBar[i] = { id }; });
    computeStats(this);
    this.hero.hp = this.stats.hp; this.hero.spirit = this.stats.spirit; this.hero.flasks = this.stats.flask;
    this.store = { wood: 30, stone: 12, iron: 4, dust: 6 };
  }

  // ───── 区画

  /** 区画へ入る。敵と仕掛けは、片付けた印から置き直す。 */
  enter(id: string, at = 'in'): void {
    const from = this.zone?.id;
    // 次に旅立つ時、門で読んだ敵の情報は畳む。前の荷の道しるべは残す。
    if (from === 'home' && id !== 'home') this.lastFall = null;
    if (from === 'home' && this.horde) this.endHorde(false);
    if (id === 'home') { this.homeZone ??= buildZone('home', this.seed); this.zone = this.homeZone; } else this.zone = buildZone(id, this.seed);
    const z = this.zone, h = this.hero;
    // 拾わずに離れた装備も、手元に入った時に知らせる。次の区画では、落ちた時の音と光を繰り返さない。
    for (const d of this.drops) if (d.item) {
      this.addItem(d.item);
      this.fx({ k: 'carried', x: d.x, y: d.y, id: d.item.id });
    }
    this.foes = []; this.allies = []; this.shots = []; this.patches = []; this.tells = []; this.drops = []; this.bodies = []; this.traps = []; this.kegs = []; this.lobs = []; this.orbs = []; this.relics = new Relics(); this.wires = []; this.hitches = []; this.stuck = []; this.queue = []; this.spans = []; this.oilFire = undefined;
    this.waking.clear(); this.errands.clear();
    this.toggles = {}; this.parry = null; this.onWardBreak = null; this.works = {}; this.wisps = []; this.shocks = []; this.braced = undefined; this.boss = null; this.duel = undefined; this.near = null; this.recall = 0;
    for (const k of ['stitch', 'anchored', 'bellrope', 'kindled', 'rewind', 'conduit', 'emberTrail', 'echo', 'retort', 'block', 'pursuit']) delete h.buffs[k];
    this.heroFlow.reset(); this.hordeFlow.reset(); this.baitFlow.clear();
    for (const k of this.used) this.bins[k].length = 0;
    this.used.length = 0;
    const p = z.marks.get(at) ?? z.mark('in'), q = z.near(p.x, p.y, 6);
    this.placeHero(q); delete h.sequence; h.combo = h.comboT = 0; h.act = null; h.buffer = null; h.vx = h.vy = h.wx = h.wy = 0; h.z = 0; h.stop = 0; h.ghost = 0.6;
    h.statuses = { slow: 0, burn: 0, burnDps: 0, rot: 0, rotDps: 0, root: 0 };
    if (id === 'home') { this.deposit(); for (const b of this.structs) { delete b.aim; if (b.hp > 0) paintStruct(this, b, true); } h.hp = this.stats.hp; h.flasks = this.stats.flask; }
    this.populate();
    if (this.lost?.zone === id) this.drops.push({ id: this.nextId(), x: this.lost.x, y: this.lost.y, t: 0, n: 0, key: 'lost' });
    for (const q of this.named[id] ?? []) this.drops.push({ id: this.nextId(), ...q, t: 0, key: 'remains' });
    this.mech = mechOf(z.id); this.mechState = {}; this.movingProps = [];
    onZoneEnter(this);
    this.bin();
    this.zoneStamp++;
    this.heroFlow.begin(z, h.x, h.y); this.heroFlow.step(z, 1e9);
    const lamp = z.marks.get('lamp');
    if (lamp) { this.hordeFlow.begin(z, lamp.x, lamp.y); this.hordeFlow.step(z, 1e9); }
    if (!this.flags[`seen:${id}`]) { this.flags[`seen:${id}`] = 1; this.note(z.name, 'place'); } else this.fx({ k: 'arrive', x: h.x, y: h.y, text: z.name });
  }

  private populate(): void {
    const z = this.zone, done = this.cleared[z.id] ?? {}, post = z.marks.get('post');
    // 落とされた前哨には、番のいなかった所にも敵が居座る。
    if (post && this.flags[`post:${z.id}`] === 2 && !z.packs.some((p) => p.guard === `post:${z.id}`)) z.packs.push({ x: post.x, y: post.y + 20, r: 60, guard: `post:${z.id}`, foes: z.packs.filter((p) => !p.boss && !p.guard && p.foes.length > 2)[0]?.foes ?? ['zombie', 'zombie', 'zombie'] });
    this.company=undefined; this.departures=[];
    this.sighting = passing(this, done, REPOP_DAYS);
    z.packs.forEach((p, i) => {
      const day = done[i];
      if (p.boss) { if (this.flags[`slain:${p.boss}`]) return; } else if (day !== undefined && (p.guard ? this.flags[p.guard] === 1 || p.guard.includes('/') && this.flags[`won:${p.guard}`] === 1 : this.day - day < REPOP_DAYS)) return;
      if (p.wake) return;
      // 灯した前哨のまわりには戻らない。門から着いた途端に囲まれると、前哨の意味がない。
      if (post && !p.boss && this.flags[`post:${z.id}`] === 1 && (p.guard === `post:${z.id}` || !p.guard && hypot(p.x - post.x, p.y - post.y) < 320 + p.r)) return;
      const group = this.spawnPack(i);
      if (this.sighting?.index === i && group.length === this.sighting.group.party.length+1) {
        const c = this.company = new Company(this,this.sighting,group);
        c.rule = farmParty(this,c) ?? marshParty(this,c) ?? highParty(this,c) ?? cityParty(this,c);
      }
    });
  }
  /** 群れを置く。wake を渡すと、起きた状態で地から出る。 */
  spawnPack(i: number, up = false): Foe[] {
    const z = this.zone, p = z.packs[i], out: Foe[] = [], lv = this.zoneLevel();
    const kinds = returned(this, i, p), passage = this.sighting?.index === i;
    // 出直しても同じ相手と戦えるよう、道中の敵の特性は戦闘や戦利品の乱数から分ける。
    const when = passage ? this.day : this.cleared[z.id]?.[i] ?? 0;
    const rng = p.boss ? this.rng : new Rng(z.seed ^ Math.imul(i+1, 0x9e3779b1) ^ Math.imul(when + this.depth*13, 0x73291037));
    const first = z.id === 'field' && this.day === 1 && !this.depth;
    const verge = first && !passage && !p.rank && Math.hypot(p.x-z.mark('in').x,p.y-z.mark('in').y) < 820;
    // 最初の畑の群れには特性二つの敵を混ぜない。足跡の隊長と納屋の番には印を一つ。
    const lead = p.boss ? 0 : passage ? (!first && rng.chance(0.2) ? 2 : 1)
      : p.rank ?? (rng.chance(0.12) ? 1 : !verge && rng.chance(0.03) ? 2 : 0);
    kinds.forEach((k, j) => {
      const a = (j / kinds.length) * 6.283 + 0.4, d = kinds.length === 1 ? 0 : p.r * (0.45 + 0.55 * ((j * 7) % 5) / 4);
      const at = z.near(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 5);
      const q = GIANTS[k] ? standingRoom(z, k, at.x, at.y, true) : at;
      if (!q) return;
      // 呼び旗と根の心は近くの一団を支える仕掛け。旗に「再起」や兵士の通り名は付かない。
      const fixed = k === 'rootheart' || k === 'boneflag';
      const rank = j === 0 ? lead : !verge && !(first && passage) && rng.chance(0.03) ? 1 : 0;
      const f = makeFoe(this, k, q.x, q.y, lv, p.boss ? { boss: p.boss } : { rank: GIANTS[k] || fixed ? 0 : rank, rng, spread: !up });
      f.pack = i + 1;
      if (fixed && p.guard) f.tint = Number(p.guard.slice(-1));
      if (p.boss) f.hp = this.bossFull(f);
      if (j === 0 && p.name) f.name = p.name;
      if (passage && j === 0) f.name = FOES[k].name;
      if (up) { f.state = 'rise'; f.stateT = this.rng.range(0.7, 1.4); f.pose = 'emerge'; f.poseDur = f.stateT; }
      this.foes.push(f); out.push(f);
    });
    return out;
  }
  /** 区画の強さ。クリア後の深い夜では、どこも主人公に合わせて強くなる。 */
  zoneLevel(): number { return levelFor(this.zone, this.level, this.depth); }
  landLevel(): number { const n = this.land().horde; return this.depth ? Math.max(n, this.level) : n; }
  /** 主を倒したのに、まだ大群を退けておらず、先の道が開いていない土地の次。なければ null。 */
  nextLand(): (typeof LANDS)[number] | null { for (let i = 0; i < LANDS.length - 1; i++) if (this.flags[`slain:${LANDS[i].lord}`] && !this.flags[`land:${LANDS[i + 1].id}`]) return LANDS[i + 1]; return null; }
  /** いま向き合っている土地：主の残る最初の土地。深い夜では、どの順に倒してもよい。 */
  land(): (typeof LANDS)[number] { const i = LANDS.findIndex((l) => !this.flags[`slain:${l.lord}`]), next = this.nextLand(); return next ? LANDS[LANDS.indexOf(next) - 1] : LANDS[i < 0 ? LANDS.length - 1 : i]; }

  deposit(): void { let n = 0; for (const k in this.bag) { n += this.bag[k as Mat]; this.store[k as Mat] += this.bag[k as Mat]; this.bag[k as Mat] = 0; } if (n) this.fx({ k: 'deposit', x: this.hero.x, y: this.hero.y, n }); }

  // ───── 一更新

  update(it: Intent, dt = STEP): void {
    if (this.over) return;
    this.tick++; this.tally.time += dt;
    this.clock(dt);
    this.relics.tick(dt);
    this.bin();
    const indexed = this.foes.length;
    this.relics.prayers.tick(this, dt);
    this.relics.alchemy.tick(this, dt);
    this.relics.iron.tick(this, dt);
    if (this.relics.horn.ranks.length) this.relics.horn.tick(this, dt);
    this.relics.retinue.tick(this, dt);
    this.relics.archery.tick(this, dt);
    this.relics.rites.tick(this, dt);
    this.relics.dead.tick(this, dt);
    this.relics.hearth.tick(this, dt);
    this.relics.keeps.tick(this, dt);
    if (this.relics.earth.pit) this.relics.earth.tick(this, dt);
    if (this.queue.length) { const due = this.queue; let any = false; for (const q of due) { q.t -= dt; if (q.t <= 0) any = true; } if (any) { this.queue = due.filter((q) => q.t > 0); for (const q of due) if (q.t <= 0 && q.by?.state !== 'dead') q.f(); } }
    if (this.braced) keepPoint(this, dt);
    if (this.spans.length) { for (const s of this.spans) { s.t -= dt; s.f(); } this.spans = this.spans.filter((s) => s.t > 0); }
    updateHero(this, it, dt);
    if (this.relics.sprout && this.relics.sprout.act !== this.hero.act) delete this.relics.sprout;
    const h = this.hero;
    // 敵の道しるべ：主人公の動いたマスが変わり、見えない敵が道を尋ねていれば作り直す。
    const gx = Math.floor(h.x / 8), gy = Math.floor(h.y / 8), hf = this.heroFlow;
    if (!hf.busy && hf.asked && (Math.abs(hf.gx - gx) + Math.abs(hf.gy - gy) > 1 || hf.stamp !== this.zone.navStamp)) hf.begin(this.zone, h.x, h.y);
    hf.step(this.zone, 2600);
    if (this.horde) { const lf = this.hordeFlow; if (!lf.busy && lf.stamp !== this.zone.navStamp) lf.begin(this.zone, this.horde.x, this.horde.y); lf.step(this.zone, 2600); }
    this.mech?.tick?.(this, dt);
    for (const f of this.baitFlow.values()) if (f.busy) f.step(this.zone, 1800);
    tickHunts(this);
    for (const errand of this.errands.values()) errand.tick(this,dt);
    this.company?.tick(this,dt);
    if (this.departures.length) this.departures=this.departures.filter(d=>d.step(this,dt));
    updateFoes(this, dt);
    if (indexed !== this.foes.length || this.outsideBins()) this.bin();
    this.updateAllies(dt);
    this.updateShots(dt);
    this.updateGround(dt);
    if (this.zone === this.homeZone) { updateBase(this, dt); updateHorde(this, dt); }
    this.updateDrops(dt);
    this.updateUse(it, dt);
    this.survey.visit(this.zone.id, h.x, h.y);
    if (this.foes.some((f) => f.state === 'dead')) this.foes = this.foes.filter((f) => f.state !== 'dead');
  }

  private clock(dt: number): void {
    const before = this.time;
    if (!this.horde || this.time < DAY_LEN - 30) this.time += dt; // 大群を退けるまで夜は明けない
    const at = (t: number): boolean => before < t && this.time >= t;
    const due = this.plan?.day === this.day;
    if (at(DUSK) && due) { this.note(this.zone.id === 'home' ? '大群が来る。灯を守れ。' : '日が暮れる。大群が来る。門へ戻れ。', 'warn'); this.fx({ k: 'dusk', x: 0, y: 0 }); }
    if (due && !this.horde && reached(this.time, HORDE_AT) && !this.flags[`horde:${this.day}`]) {
      if (this.zone.id === 'home') this.beginHorde();
      else if (!reached(before, HORDE_AT)) this.note('大群が聖堂に着いた。夜半までなら、まだ間に合う。', 'warn');
    }
    if (due && reached(this.time, MIDNIGHT) && !this.horde && !this.flags[`horde:${this.day}`]) {
      // 戻らなかった：置いた物が持ちこたえる分だけ残る。
      this.flags[`horde:${this.day}`] = 1; resolveAway(this); this.note('大群は、あなたのいない本拠地を通り過ぎた。', 'warn'); this.schedule(3);
    }
    if (this.time >= DAY_LEN) { this.time -= DAY_LEN; this.day++; this.dawn(); }
  }
  private dawn(): void {
    const graves = this.structs.filter((b) => b.kind === 'grave' && b.hp > 0).length + (this.flags.buried ?? 0);
    if (graves) this.store.dust += Math.min(30, graves * 2);
    // 加わった者の働き。
    for (const [who, m, n] of [['deserter', 'wood', 6], ['ferry', 'dust', 4], ['miner', 'iron', 4], ['miner', 'stone', 5]] as const) if (this.flags[`join:${who}`]) this.store[m] += n;
    if (!this.plan) this.schedule(this.day < 3 ? 3 - this.day : 1);
    if (this.plan && this.plan.day === this.day + 1) this.fx({ k: 'sign', x: 0, y: 0, text: this.plan.kind });
    if (this.plan?.day === this.day) this.note('今夜、大群が来る。', 'warn');
    // 灯した前哨は、時々落とされる。取り返せる（設計書「拠点と大群」）。
    const posts = Object.keys(this.flags).filter((k) => k.startsWith('post:') && this.flags[k] === 1);
    if (posts.length > 2 && this.day > 4 && this.rng.chance(0.14)) { const k = this.rng.pick(posts); if (!k.includes(this.zone.id)) { this.flags[k] = 2; this.note(`前哨「${WORLD[k.split(':')[1]]?.name ?? ''}」の灯が落とされた。`, 'warn'); } }
    this.fx({ k: 'dawn', x: 0, y: 0, n: this.day });
  }
  /** 灯の前で休む：日暮れか夜明けまで時を進める。大群の来る夜は、夜明けまでは眠れない。 */
  waitTo(to: 'dusk' | 'dawn'): boolean {
    if (this.horde || this.zone.id !== 'home') return false;
    const due = this.plan?.day === this.day && !this.flags[`horde:${this.day}`];
    if (to === 'dawn') { if (due) return false; this.time = DAY_LEN - 0.01; } else { if (this.time >= DUSK) return false; this.time = DUSK - 0.01; }
    this.hero.hp = this.stats.hp; this.hero.spirit = this.stats.spirit; this.hero.flasks = this.stats.flask;
    return true;
  }
  /** 灯を高く上げ、次の大群を今夜に呼ぶ（待つための日を作らない）。 */
  callHorde(): boolean {
    if (this.horde || !this.plan || this.zone.id !== 'home' || this.flags[`horde:${this.day}`]) return false;
    this.plan.day = this.day; this.time = Math.max(this.time, HORDE_AT - 25);
    return true;
  }
  schedule(inDays: number): void { this.plan = planHorde(this, this.day + inDays); }
  beginHorde(): void {
    if (this.horde || !this.plan || this.zone.id !== 'home') return;
    this.flags[`horde:${this.day}`] = 1; this.time = Math.max(this.time, HORDE_AT);
    this.horde = startHorde(this, this.plan);
    if (this.horde.siege) this.flags[`met:${this.plan.kind}`] = 1;
    this.fx({ k: 'hordestart', x: 0, y: 0, text: this.plan.kind });
  }
  endHorde(won: boolean): void {
    const hd = this.horde, plan = this.plan;
    if (!hd || !plan) return;
    this.lastDefense = { ...hd.record, traces: hd.approaches.traces(), won, hp: won ? Math.max(0, hd.hp) : 0 };
    this.horde = null;
    this.recentHordes = [plan.kind, ...this.recentHordes].slice(0, 3);
    for (const f of this.foes) if (f.horde) { f.state = 'dead'; if (won === false) this.fx({ k: 'vanish', x: f.x, y: f.y }); }
    if (won) { this.tally.hordes++; rewardHorde(this, hd, plan); } else {
      for (const b of this.structs) { if (b.hp <= 0) continue; b.hp = Math.max(0, b.hp - b.max * this.rng.range(0.35, 0.8)); if (b.hp <= 0) this.unpaint(b); }
      this.shots = this.shots.filter(s => !s.raider || s.team !== 'foe');
      this.note('灯が消えた。壊れた施設は修理できる。', 'warn');
      this.fx({ k: 'hordelost', x: hd.x, y: hd.y });
    }
    if (this.time < DAY_LEN - 40) this.time = DAY_LEN - 40; // 退けたら夜明けが近い
    this.schedule(won ? 4 : 3);
  }
  hurtLamp(d: number, f?: Foe, flight?: import('./approach').Footfall[], arrow?: import('./approach').ArrowFlight): void {
    const hd = this.horde;
    if (!hd || hd.hp <= 0 || d <= 0) return;
    d = Math.min(d, hd.hp);
    if (f) {
      hd.record.damage[f.kind] = (hd.record.damage[f.kind] ?? 0) + d;
      hd.approaches.harm(f, hd.bout, d, flight, arrow);
    }
    hd.hp -= d;
    this.fx({ k: 'lamphit', x: hd.x, y: hd.y, n: d, text: f?.kind, id: f?.id });
  }
  structFell(b: Structure): void { this.unpaint(b); if (b.kind === 'herbs') this.refresh(); this.fx({ k: 'structfell', x: b.x, y: b.y, text: b.kind }); }
  unpaint(b: Structure): void { paintStruct(this, b, false); }

  // ───── 仲間・飛ぶ物・地に残る物

  private updateAllies(dt: number): void {
    const h = this.hero;
    // 従えた者は、主人公が打った敵へ向かう。指していない間は、すぐ近くへ来た者だけを払う（放っておいて敵が減る遊びにしない）。
    if (this.focusT > 0) this.focusT -= dt;
    const target = this.allies.length && this.focusT > 0 ? this.foeById(this.focus) : undefined;
    const mark = target && target.state !== 'dead' && !target.hidden ? target : undefined;
    for (const a of this.allies) {
      a.t += dt; a.poseT += dt;
      if (a.hp <= 0 || a.t >= a.life || a.kind === 'decoy') continue;
      if (a.cd > 0) a.cd -= dt;
      a.moving = false;
      const dh = hypot(h.x - a.x, h.y - a.y);
      const aim = a.quarry;
      if (aim && (a.t > 4 || aim.state === 'dead' || aim.hidden || hypot(aim.x - a.x, aim.y - a.y) > 196 || !this.zone.sees(a.x, a.y, aim.x, aim.y))) delete a.quarry;
      const order = a.order;
      delete a.order;
      const called = order && order.hp > 0 && !order.hidden && this.zone.sees(a.x,a.y,order.x,order.y) ? order : undefined;
      const f = dh >= 420 ? null : called ?? a.quarry ?? (mark && hypot(mark.x - a.x, mark.y - a.y) < 340 && this.zone.sees(a.x, a.y, mark.x, mark.y) ? mark : this.nearest(a.x, a.y, 96));
      let tx = h.x, ty = h.y, stop = 46;
      if (f) { tx = f.x; ty = f.y; stop = a.reach + f.r - 4; }
      const dx = tx - a.x, dy = ty - a.y, d = hypot(dx, dy);
      if (a.pose === 'attack' && a.poseT < a.poseDur) continue;
      a.pose = 'idle';
      if (f && d <= a.reach + f.r) {
        a.heading = Math.atan2(dy, dx);
        if (a.cd <= 0) {
          a.cd = a.kind === 'shade' ? 1.1 : 0.95; a.pose = 'attack'; a.poseT = 0; a.poseDur = 0.45;
          // 号令で呼び直すと振りかけた一打もやり直し。新しい場所に前の一打を持ち込まない。
          const started = a.windup = a.t;
          this.after(0.2, () => {
            if (a.windup !== started || a.hp <= 0 || a.t >= a.life || !this.allies.includes(a)) return;
            delete a.windup;
            strike(this, { shape:'arc', x:a.x, y:a.y, dir:a.heading, r:a.reach+10, w:2 }, a.hit);
          });
        }
        continue;
      }
      if (d > stop) {
        const flow = d > 60 && tx === h.x ? this.heroFlow.dir(a.x, a.y) : null, ang = flow ?? Math.atan2(dy, dx), v = a.speed * (dh > 300 ? 1.7 : 1) * dt, z = this.zone;
        const nx = a.x + Math.cos(ang) * v, ny = a.y + Math.sin(ang) * v;
        if (z.passes(nx, ny, 4)) { a.x = nx; a.y = ny; } else if (z.passes(nx, a.y, 4)) a.x = nx; else if (z.passes(a.x, ny, 4)) a.y = ny;
        a.heading = ang; a.moving = true; a.walk += v / 26; a.pose = 'walk';
        if (dh > 620) { const p = z.near(h.x, h.y, 5); a.x = p.x; a.y = p.y; }
      }
    }
    if (this.allies.some((a) => a.hp <= 0 || a.t >= a.life)) {
      const gone = this.allies.filter((a) => a.hp <= 0 || a.t >= a.life);
      this.allies = this.allies.filter((a) => a.hp > 0 && a.t < a.life);
      for (const a of gone) {
        fallen(this, a);
        this.fx({ k: 'allygone', x: a.x, y: a.y, text: a.kind });
        if (a.role === 'king') this.relics.dead.inherit(this, a);
      }
    }
  }

  private updateShots(dt: number): void {
    const h = this.hero;
    tickWires(this, dt);
    const reliquary = this.shots.length && this.patches.some(p => p.kind === 'coffer');
    const mist = this.shots.length ? this.patches.findIndex(p => p.hit.screen) : -1;
    let gone = false;
    for (const s of this.shots) {
      if (s.team === 'foe' && this.relics.keeps.still && this.relics.keeps.held(s)) continue;
      // 命中判定も追尾も弾の経過時間で進める。煙から抜ければ元の速さと射程に戻る。
      let flight = dt;
      if (mist >= 0 && s.team === 'foe') for (let i = mist; i < this.patches.length; i++) {
        const p = this.patches[i];
        if (p.hit.screen && hypot(s.x - p.x, s.y - p.y) <= p.r) { flight /= 3; break; }
      }
      s.t += flight;
      if (s.home > 0) {
        const target = s.quarry ? this.foeById(s.quarry) : undefined;
        const bird = target && target.hp>0 && !target.hidden ? target : undefined;
        const t = s.team === 'hero' ? bird ?? guideShot(this, s, flight) : h.dead > 0 ? null : h;
        if (s.quarry) {
          // 見張り台からは足元へも撃ち下ろす。遠くの鳥を狙った矢は地上の敵の頭を越える。
          const z = bird ? bird.z + Math.min(22, bird.r * 1.5) : 11;
          const range = t ? hypot(t.x - s.x, t.y - s.y) : 92;
          s.z += (z - s.z) * Math.min(1, hypot(s.vx, s.vy) * flight / Math.max(1, range - 6));
        }
        if (t) { const v = hypot(s.vx, s.vy), a = Math.atan2(s.vy, s.vx); let q = Math.atan2(t.y - s.y, t.x - s.x) - a; q -= Math.round(q / 6.283185) * 6.283185; const b = a + Math.max(-s.home * flight, Math.min(s.home * flight, q)); s.vx = Math.cos(b) * v; s.vy = Math.sin(b) * v; }
      }

      if (s.back) { const v = hypot(s.vx, s.vy), a = Math.atan2(h.y - s.y, h.x - s.x); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; if (hypot(h.x - s.x, h.y - s.y) < 14) s.life = 0; }
      const px = s.x, py = s.y;
      s.x += s.vx * flight; s.y += s.vy * flight;
      s.onTick?.(this, s, flight);
      let end = s.t >= s.life;
      if (s.team === 'hero') {
        end = advanceShot(this, s, px, py);
        // 矢を止める物そのものを狙う仕掛けも、実際に届いた場所だけで動かす。
        if (s.swoop === undefined && !s.hit.hazard && (s.hit.basic || s.hit.kindle || this.boss?.unravel || this.mech?.blow || this.company?.rule?.blow))
          this.landHit(circle(s.x, s.y, s.r), s.hit, s);
        if (!end && s.swoop === undefined) this.breakPots(circle(s.x, s.y, s.r));
      } else {
        const stopped = crossWall(this, s, px, py);
        end ||= stopped;
        if (!end && this.mech?.intercept?.(this, s)) { s.life = -1; gone = true; continue; }
        if (!end && this.relics.alchemy.catchShot(this, s)) { s.life = -1; gone = true; continue; }
        if (!end && this.company?.rule?.intercept) {
          const into=this.company.rule.intercept(this,s);
          if (into==='turned') continue;
          if (into==='caught') { s.life=-1; gone=true; continue; }
        }
        if (!stopped && reliquary && interceptAtCoffer(this, s, px, py)) { s.life = -1; gone = true; continue; }
        if (!end && sealed(this, s)) { s.life = -1; gone = true; continue; }
        if (!end && reflectShot(this, s)) continue;
        if (!end && this.relics.dead.block(this, s)) { s.life = -1; gone = true; continue; }
        if (!stopped && foeStrike(this, s.raider ?? this.foeById(s.from) ?? null, circle(s.x, s.y, s.r), s.hit.dmg, s.hit.type, { missile: s, incoming: Math.atan2(-s.vy, -s.vx), approach: s.approach, push: s.hit.push ?? 60, ...(s.hit.slow ? { slow: s.hit.slow } : {}), ...(s.hit.rot ? { rot: s.hit.rot } : {}), ...(s.hit.burn ? { burn: s.hit.burn } : {}) })) end = true;
      }
      if (end && s.hitch) { s.hitch(s.x, s.y); delete s.hitch; }
      if (end && s.ret && !s.back && s.team === 'hero' && (s.returning || s.t >= s.life * 0.9)) { turnShot(this,s); end=false; }
      if (end) { s.life = -1; gone = true; s.onEnd?.(this, s); }
    }
    if (gone) this.shots = this.shots.filter((s) => s.life >= 0);
    for (const o of this.orbs) {
      o.t += dt;
      if (o.satellite) { sideLamps(this,o,dt); continue; }
      if (o.watch?.target) advanceWatch(this, o, dt);
      const c = o.still ?? h;
      for (let i = 0; i < o.n; i++) {
        if (o.fuel[i] <= 0) continue;
        const { x, y } = lampAt(this, o, i);
        if (o.hit.kindle && this.patches.length) this.lightOil(circle(x, y, 11));
        for (const f of this.foesNear(x, y, 32)) { if (f.state === 'dead' || f.hidden || hypot(f.x - x, f.y - y) > f.r + 11 || (o.seen.get(f.id) ?? 0) > o.t || !this.zone.sees(x, y, f.x, f.y)) continue; o.seen.set(f.id, o.t + 0.5); hitFoe(this, f, o.hit, c.x, c.y); if (--o.fuel[i] <= 0) { this.fx({ k: 'allygone', x, y, text: 'lamp' }); break; } }
      }
    }
    this.orbs = this.orbs.filter((o) => o.t < o.life && o.fuel.some((n) => n > 0));
    for (const s of this.stuck) s.t -= dt;
    this.stuck = this.stuck.filter((s) => s.t > 0);
  }

  private updateGround(dt: number): void {
    const h = this.hero;
    let fire = 0, rot = 0;
    for (const p of this.patches) {
      p.t += dt;
      if (p.chime) advanceBell(this, p, dt);
      else if (p.tide) this.relics.alchemy.flow(this, p, dt);
      else if (p.follow) { p.x = h.x; p.y = h.y; }
      if (p.kind === 'coffer' || (p.tick -= dt) > 0) continue;
      p.tick += p.every;
      const s = circle(p.x, p.y, p.r);
      if (p.team === 'hero') {
        if (!(h.cds.scald > 0) && p.hit.hazard && !p.hit.facility && p.kind === 'fire' && h.dead <= 0 && h.ghost <= 0 && inShape(s, h.x, h.y, -3)) {
          this.heroDot(2.4 * foeDmg(this.zoneLevel()), 'fire');
          h.cds.scald = p.every * 0.95;
        }
        if (p.kind === 'bell') { if (p.chime?.folded) continue; ringBell(this, p); }
        if (p.hit.kindle) this.lightOil(s);
        if (p.kind === 'smoke' && !p.hit.screen && inShape(s, h.x, h.y, 0)) this.heal(smokeHeal(this.stats));
        for (const f of this.foesNear(p.x, p.y, p.r + 30)) {
          if (f.state === 'dead' || f.state === 'sleep' || !inShape(s, f.x, f.y, f.r)) continue;
          if (p.hit.ground && f.z > 12 || p.hit.solid && FOES[f.kind].sound === 'ghost') continue;
          if (!this.zone.sees(p.x, p.y, f.x, f.y)) continue;
          if (p.hit.ground && !p.hit.facility && freeFraction(this,p.x,p.y,f.x-p.x,f.y-p.y,true) < 1) continue;
          if (p.hit.dmg > 0) {
            // 重なった火や沼は、一つ分だけ焼く。据えた鐘だけは、置いた数だけ鳴る。
            if (p.molt) {
              if (p.molt.seen.has(f.id) || f.state==='rise' || f.immune>0 || f.cds.shed>0) continue;
              p.molt.seen.add(f.id);
              f.cds.shed = 0.55;
            } else if (p.kind !== 'bell') {
              if (f.cds[`on.${p.kind}`] > 0) continue;
              f.cds[`on.${p.kind}`] = p.every * 0.95;
            }
            hitFoe(this, f, p.kind === 'bell' ? chimeHit(p, f) : { ...p.hit, far:true, stop:0, quiet:true }, p.x, p.y);
          } else {
            if (p.hit.oil) f.oil = Math.max(f.oil, p.hit.oil);
            if (p.hit.slow) f.slow = Math.max(f.slow, p.hit.slow);
          }
        }
      } else if (h.dead <= 0 && inShape(s, h.x, h.y, -3) && h.ghost <= 0) {
        if (p.kind === 'fire') fire = Math.max(fire, p.hit.dmg);
        else if (p.kind === 'rot') rot = Math.max(rot, p.hit.dmg);
        else this.heroDot(p.hit.dmg, p.hit.type);
      }
    }
    // 一つの火の海を何枚の円で描いたかで、受ける傷が何倍にもならないようにする。
    // 炎の外周をすり抜ける時も、踏んだ順やコマのずれにかかわらず、同じ火なら半秒に一度。
    if (fire > 0 && !(h.cds.fireFloor > 0)) { this.heroDot(fire, 'fire'); h.cds.fireFloor = 0.49; }
    if (rot > 0 && !(h.cds.rotFloor > 0)) { this.heroDot(rot, 'taint'); h.cds.rotFloor = 0.49; }
    this.patches = this.patches.filter((p) => p.t < p.life);
    if (this.relics.alchemy.mandibles.length) this.relics.alchemy.jaws(this, dt);
    for (const t of this.tells) {
      const owner = t.foe ? this.foeById(t.foe) : undefined;
      if (t.grip && owner && t.t < t.dur) {
        t.x = owner.x + t.grip.x;
        t.y = owner.y + t.grip.y;
      }
      t.t += dt * (owner?.pace ?? 1);
      if (t.glare === 'crown' && owner) { t.x = owner.x; t.y = owner.y; }
      if (t.glare === 'stand' && !this.zone.posts.some(p => p.x === t.x && p.y === t.y)) t.t = t.dur + 1;
    }
    if (this.tells.length) this.tells = this.tells.filter(t => t.t < t.dur + (t.stay ?? 0) + 0.06 && (!t.active || t.active()));
    for (const t of this.traps) {
      t.t += dt;
      if (t.t < 0.35 || t.t >= t.life) continue;
      // 同時に踏まれたら縁から深く踏み込んだ方。飛び越えた敵や壁の陰は狙わない。
      let target: Foe | undefined, reach = t.r * 0.7;
      for (const f of this.foesNear(t.x, t.y, reach)) {
        if (f.state === 'dead' || f.state === 'sleep' || f.hidden || f.z >= 14) continue;
        const d = hypot(f.x - t.x, f.y - t.y) - f.r;
        if (d >= reach || !this.zone.sees(t.x, t.y, f.x, f.y)) continue;
        target = f; reach = d;
      }
      if (target) { t.life = -1; t.fire(target); }
    }
    this.traps = this.traps.filter((t) => t.t < t.life);
    for (const k of this.kegs) {
      if (k.roll) this.relics.alchemy.roll(this, k, dt);
      k.t -= dt;
    }
    const blown = this.kegs.filter((k) => k.t <= 0);
    if (blown.length) { this.kegs = this.kegs.filter((k) => k.t > 0); for (const k of blown) k.fire(k.x, k.y); }
    if (this.lobs.length) { for (const l of this.lobs) l.t += dt; const done = this.lobs.filter((l) => l.t >= l.dur); if (done.length) { this.lobs = this.lobs.filter((l) => l.t < l.dur); for (const l of done) l.done(); } }
    for (const b of this.bodies) b.t += dt;
    if (this.bodies.length > 70) this.bodies.splice(0, this.bodies.length - 70);
    for (const k in this.toggles) {
      const t = this.toggles[k];
      if (k === 'shroud' && !t.hp) {
        // 一枚の布を無期限の自動攻撃にしない。衣を外したらそこで切れる。
        if (!this.flag('shroudEats')) { delete this.toggles[k]; continue; }
        if ((this.works.eat = (this.works.eat ?? 1.4) - dt) <= 0) {
          const b = this.corpses(h.x, h.y, t.r + 30).find(b => this.zone.sees(h.x, h.y, b.x, b.y));
          if (!b) { this.shed(); continue; }
          this.takeCorpse(b); this.works.eat = 2;
          this.relics.dead.feed(this, b);
        }
      }
      if (t.hp) {
        h.hp = Math.max(1, h.hp - this.stats.hp * t.hp * dt);
        if (h.hp <= 1 && k === 'shroud') { this.shed(); continue; }
      }
      if ((t.tick -= dt) <= 0) { t.tick = 0.45; for (const f of this.foesNear(h.x, h.y, t.r + 20)) if (f.state !== 'dead' && f.state !== 'sleep' && hypot(f.x - h.x, f.y - h.y) < t.r + f.r && this.zone.sees(h.x, h.y, f.x, f.y)) hitFoe(this, f, { ...t.hit, far: true, stop: 0, quiet: true }, h.x, h.y); }
    }
  }

  // ───── 敵を探す

  private bin(): void {
    const { bins, used } = this;
    for (let i = 0; i < used.length; i++) bins[used[i]].length = 0;
    used.length = 0;
    this.spined = false;
    const {foes,byNumber} = this;
    for (let i=0;i<foes.length;i++) {
      const f=foes[i];
      byNumber[f.id & (byNumber.length-1)]=i;
      if (f.kind==='eel') this.spined=true;
      const k = Math.max(0, Math.min(BW - 1, (f.x / BIN) | 0)) + Math.max(0, Math.min(BH - 1, (f.y / BIN) | 0)) * BW;
      if (!bins[k].length) used.push(k);
      bins[k].push(f);
    }
  }
  /** 歩いた分は索敵の余白に収まる。瞬間移動・地中からの飛び出しで体の縁が
   * 余白を越えた時は、同じ刻みの矢・罠・援護射撃から移動先を探せるようにする。 */
  private outsideBins(): boolean {
    const { bins, used } = this;
    for (let i = 0; i < used.length; i++) {
      const k = used[i], group = bins[k];
      const cx = (k % BW + 0.5) * BIN, cy = (((k / BW) | 0) + 0.5) * BIN;
      for (let j = 0; j < group.length; j++) {
        const f = group[j], room = BIN / 2 + REACH_PAD - f.r;
        if (Math.abs(f.x - cx) >= room || Math.abs(f.y - cy) >= room) return true;
      }
    }
    return false;
  }
  /** 予兆・矢・見張り台が、毎回大群を先頭から探すのを避ける。
   * 番号は増え続けるので、直近の添字だけを覚える。同じ欄に重なった時や途中で倒れた時にも
   * 別の相手に移らないよう、必ず本当の番号と照合する。 */
  foeById(id: number | undefined): Foe | undefined {
    if (id===undefined) return;
    const f=this.foes[this.byNumber[id & (this.byNumber.length-1)]];
    if (f?.id===id) return f;
    return this.foes.find(q=>q.id===id);
  }
  /** 長い背がある時だけ、頭が遠い相手も一打の候補に加える。索敵には尾を含めない。 */
  inReach(x:number,y:number,r:number): Foe[] {
    return this.foesNear(x,y,this.spined?r+125:r);
  }
  foesNear(x: number, y: number, r: number): Foe[] {
    const out: Foe[] = [], { bins } = this, R = r + REACH_PAD; // 最大の半径と、一更新の間に動いた分のゆとり
    const x0 = Math.max(0, ((x - R) / BIN) | 0), x1 = Math.min(BW - 1, ((x + R) / BIN) | 0), y0 = Math.max(0, ((y - R) / BIN) | 0), y1 = Math.min(BH - 1, ((y + R) / BIN) | 0);
    for (let by = y0; by <= y1; by++) for (let bx = x0; bx <= x1; bx++) { const b = bins[bx + by * BW]; for (let i = 0; i < b.length; i++) { const f = b[i], dx = f.x - x, dy = f.y - y, q = r + f.r; if (dx * dx + dy * dy <= q * q) out.push(f); } }
    return out;
  }
  eachPair(fn: (a: Foe, b: Foe) => void): void {
    const { bins, used } = this;
    for (let u = 0; u < used.length; u++) {
      const k = used[u], a = bins[k], bx = k % BW, by = (k / BW) | 0;
      for (let i = 0; i < a.length; i++) {
        const f = a[i];
        if (f.state === 'dead' || f.state === 'sleep' || f.hidden) continue;
        for (let j = i + 1; j < a.length; j++) if (a[j].state !== 'dead' && !a[j].hidden) fn(f, a[j]);
      }
      for (let edge=0; edge<4; edge++) {
        if (by===BH-1 && edge>0) break;
        if (bx===0 && edge===1 || bx===BW-1 && (edge===0 || edge===3)) continue;
        const b = bins[k+NEXT_BIN[edge]];
        if (!b.length) continue;
        for (let i = 0; i < a.length; i++) { const f = a[i]; if (f.state === 'dead' || f.hidden) continue; for (let j = 0; j < b.length; j++) if (b[j].state !== 'dead' && !b[j].hidden) fn(f, b[j]); }
      }
    }
  }
  nearest(x: number, y: number, r: number, skip?: Set<number>, cross?: Hit['cross']): Foe | null {
    let best: Foe | null = null, bd = r;
    for (const f of this.foesNear(x, y, r)) {
      if (f.state === 'dead' || f.hidden || skip?.has(f.id) || cross && otherSide(cross, f.id)) continue;
      const d = hypot(f.x - x, f.y - y) - f.r;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }
  structsNear(x: number, y: number, r: number): Structure[] { return this.zone === this.homeZone ? this.structs.filter((b) => b.hp > 0 && Math.abs(b.x - x) < r + b.r && Math.abs(b.y - y) < r + b.r) : []; }
  corpses(x: number, y: number, r: number): Body[] { return this.bodies.filter((b) => !b.used && b.t > 0.25 && hypot(b.x - x, b.y - y) < r).sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y)); }
  takeCorpse(b: Body): void { b.used = true; const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
  targetOf(f: Foe): { x: number; y: number; r: number } { return f.tgt ?? this.hero; }

  // ───── 主人公の働き（技・敵の動きから呼ぶ）

  fx(e: Fx): void { if (this.events.length < 600) this.events.push(e); }
  /** たまった合図を取り出す（描画と音が毎フレーム読む）。 */
  takeFx(): Fx[] { return this.events.splice(0); }
  note(text: string, kind = 'info'): void { this.notes.push({ text, kind }); if (this.notes.length > 20) this.notes.shift(); }
  ask(a: Ask): void { this.asks.push(a); }
  nextId(): number { return this.ids++; }
  /** 刃を返す、弦を引き直すなど、まだ手元で続ける一手。飛び立った矢は対象にしない。 */
  afterHeld(t: number, f: () => void): void {
    this.queue.push({ t, held: true, f: () => { if (this.hero.dead <= 0) f(); } });
  }
  after(t: number, f: () => void): void { if (t <= 0) f(); else this.queue.push({ t, f }); }
  /** 主の手を離れた攻撃。のけぞりでは消えず、撤退か討伐で戦いが終われば着弾しない。 */
  foeAfter(by: Foe, t: number, f: () => void): void {
    if (t <= 0) f(); else this.queue.push({ t, f, by });
  }
  during(t: number, f: () => void): void { this.spans.push({ t, f }); }
  flag(n: string): number { return this.statFlags[n] ?? 0; }
  buff(n: string, t: number): void { this.hero.buffs[n] = Math.max(this.hero.buffs[n] ?? 0, t); }
  buffed(n: string): boolean { return (this.hero.buffs[n] ?? 0) > 0; }
  power(type: Wound, fam: Family | Power, tags: readonly Tag[], kit?: AttackKit): number { return powerOf(this, type, fam, tags, kit); }
  family(): Family { return familyOf(this.gear.weapon); }
  gainSpirit(n: number): void { this.hero.spirit = Math.min(this.stats.spirit, this.hero.spirit + n); }
  heal(n: number, leech = false): void { const h = this.hero; if (h.dead > 0 || n <= 0) return; h.hp = Math.min(this.stats.hp, h.hp + (leech ? n : healing(this.stats, n))); if (!leech) this.fx({ k: 'heal', x: h.x, y: h.y, n }); }
  /** art は護りの見た目。省けば祈りの護りの枠になる。 */
  breakWard(): void {
    const f = this.onWardBreak;
    if (f) { this.onWardBreak = null; f(); }
  }
  ward(n: number, dur: number, art?: string): void {
    const h = this.hero;
    // 最後の一撃で硝子の護りが即座に付いても、先に割れた祈りの一撃を握りつぶさない。
    if (h.ward <= 0) this.breakWard();
    this.works.glass = art === 'panes' ? 1 : 0;
    this.works.tallow = art === 'tallow' ? n : 0;
    h.ward = Math.max(h.ward, n); h.wardT = Math.max(h.wardT, dur);
    this.fx({ k: 'wardup', ...(art ? { art } : {}), x: h.x, y: h.y });
  }
  /** 一歩も動かない時も、足の沈みと次の一歩の速さは移った先の水深で決まる。 */
  placeHero(p: { x: number; y: number }): void {
    const h = this.hero;
    h.x = p.x; h.y = p.y; h.wet = this.zone.wade(p.x, p.y);
    this.survey.visit(this.zone.id, p.x, p.y);
  }
  heroMove(dx: number, dy: number): void {
    if (this.mechState.aboard) return;
    const h = this.hero, z = this.zone;
    // 速い動きで壁を抜けないよう、細かく刻む。
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
    for (let i = 0; i < n; i++) {
      const sx = dx / n, sy = dy / n, l = Math.hypot(sx, sy) || 1;
      if (z.passes(h.x + sx, h.y + sy, 4)) { h.x += sx; h.y += sy; continue; }
      // 壁に沿って滑る。壁へほぼまっすぐ向かう時は、沿う分がないに等しいので、下の角よけに回す。
      if (Math.abs(sx) > l * 0.2 && z.passes(h.x + sx, h.y, 4)) { h.x += sx; continue; }
      if (Math.abs(sy) > l * 0.2 && z.passes(h.x, h.y + sy, 4)) { h.y += sy; continue; }
      // 角に引っかかったら、先の空いている近い側へずらす。
      const ox = -sy / l, oy = sx / l, m = l * 0.8;
      // 幅が一マスの隙間は、体が真ん中に揃わないと通れない。手で揃えるのは無理なので、進む向きの隙間へ吸い寄せる。
      const cx = (Math.floor(h.x / CELL) + 0.5) * CELL, cy = (Math.floor(h.y / CELL) + 0.5) * CELL;
      if (Math.abs(sy) >= Math.abs(sx) && h.x !== cx && z.passes(cx, h.y + sy, 4)) { h.x += Math.max(-m, Math.min(m, cx - h.x)); continue; }
      if (Math.abs(sx) >= Math.abs(sy) && h.y !== cy && z.passes(h.x + sx, cy, 4)) { h.y += Math.max(-m, Math.min(m, cy - h.y)); continue; }
      let k = 0;
      for (const o of ROUND) if (z.passes(h.x + sx + ox * o, h.y + sy + oy * o, 4) && z.passes(h.x + ox * m * Math.sign(o), h.y + oy * m * Math.sign(o), 4)) { k = Math.sign(o); break; }
      if (!k) break;
      h.x += ox * m * k; h.y += oy * m * k;
    }
    if (!z.passes(h.x, h.y, 2)) { const p = z.near(h.x, h.y, 4, 60); h.x += (p.x - h.x) * 0.3; h.y += (p.y - h.y) * 0.3; }
    h.wet = z.wade(h.x, h.y);
  }
  blink(x: number, y: number): void { const h = this.hero, p = this.aimPoint(x, y, 260), q = this.zone.near(p.x, p.y, 5, 80); this.fx({ k: 'vanish', x: h.x, y: h.y }); this.placeHero(q); h.ghost = Math.max(h.ghost, 0.2); this.fx({ k: 'vanish', x: h.x, y: h.y }); }
  yank(x: number, y: number): void { const h = this.hero, dx = x - h.x, dy = y - h.y; this.during(0.22, () => this.heroMove((dx / 0.22) * STEP, (dy / 0.22) * STEP)); }
  /** 狙った所を、届く範囲の、壁の手前に収める。 */
  aimPoint(ax: number, ay: number, reach: number): { x: number; y: number } {
    const h = this.hero, dx = ax - h.x, dy = ay - h.y, d = Math.max(1, hypot(dx, dy)), D = Math.min(reach, d), z = this.zone;
    let x = h.x, y = h.y;
    for (let s = 0; s <= D; s += 6) { const px = h.x + (dx / d) * s, py = h.y + (dy / d) * s; if (z.blocksShot(px, py)) break; x = px; y = py; }
    return { x, y };
  }
  dodged(f: Foe | null): void {
    const h = this.hero;
    if ((h.cds.dodged ?? 0) > 0) return;
    h.cds.dodged = 0.3; this.fx({ k: 'dodged', x: h.x, y: h.y });
    if (this.flag('dodgespirit')) this.gainSpirit(15);
    virtueDodged(this);
    void f;
  }
  heroStagger(a: number): void {
    const h = this.hero;
    if (this.stats.poise >= 100 || (h.cds.stagger ?? 0) > 0) return;
    h.cds.stagger = 2.2;
    // 振り始めに次の段を予約する。出せずに潰された攻撃は、続く一打の足掛かりにならない。
    if (h.act?.kind === 'attack' && !h.act.fired) h.combo = h.comboT = 0;
    const dur = 0.42 * (1 - Math.min(0.6, this.stats.poise / 200));
    h.z = 0;
    delete h.sequence;
    h.act = { kind: 'stagger', t: 0, hitAt: 0, fired: true, freeAt: dur, dur, dir: a + Math.PI, pose: 'hurt', step: 0, lunge: 0, lungeT: 0 };
    h.buffer = null; h.ghost = Math.max(h.ghost, dur + 0.25);
  }
  heroDot(d: number, type: Wound, ailment = false): void { hurtHero(this, d, type, this.hero.x, this.hero.y, { dot: true, ailment }); }
  /** 舟が引き返しても荷を拾えるよう、乗った岸を覚える。地上と地下で桟橋の名も航路も違う。 */
  embark(dock: { x: number; y: number }, route = 1): void {
    const m = this.mechState;
    m.dockX = dock.x; m.dockY = dock.y; m.aboard = route;
  }
  heroDown(f: Foe | null, type?: Wound): void {
    const h = this.hero;
    this.wisps = []; delete h.buffs.anchored; delete h.buffs.stitch; delete this.works.lastStitch; delete h.buffs.retort; delete h.buffs.block; delete h.buffs.pursuit;
    delete h.sequence; h.hp = 0; h.dead = 3; h.z = 0; h.combo = h.comboT = 0; h.act = null; this.tally.deaths++; this.toggles = {}; h.wx = h.wy = 0;
    const n = Object.values(this.bag).reduce((a, b) => a + b, 0);
    // 新しい荷が落ちる時だけ前の荷を失う。手ぶらで取りに戻って倒れた時は残す。
    const dropped = n > 0 && this.zone.id !== 'home';
    this.lastFall = { zone: this.zone.id, type, duel: defeat(this), raid: !!this.horde, dropped, replaced: dropped && !!this.lost,
      cause: f ? { kind: f.kind, name: f.name, traits: [...f.traits] } : undefined };
    if (dropped) {
      // 渡し舟では、出発した桟橋に引き上げる。水中には拾いに行けない。
      const m = this.mechState;
      const p = m.aboard ? { x: m.dockX, y: m.dockY } : h;
      this.lost = { zone: this.zone.id, x: p.x, y: p.y, mats: this.bag, ...(m.aboard ? { dock: true } : {}) }; this.bag = emptyMats();
    }
    this.fx({ k: 'herodown', x: h.x, y: h.y, text: f?.name ?? (f ? FOES[f.kind].name : '') });
  }
  revive(): void {
    const h = this.hero, horde = this.horde;
    h.hp = this.stats.hp; h.spirit = this.stats.spirit; h.flasks = this.stats.flask; h.ghost = 2; h.dead = 0; h.ward = 0;
    if (this.zone.id === 'home') {
      // 大群のさなかは、門で起き上がって戦い続ける。代わりに灯が傷つく。倒れている間に済んだ大群の報いは、足元に残る。
      this.placeHero(this.zone.mark('in')); if (horde) { horde.hp = Math.max(0, horde.hp - horde.max * 0.22); horde.record.deaths++; } h.statuses = { slow: 0, burn: 0, burnDps: 0, rot: 0, rotDps: 0, root: 0 };
    } else this.enter('home');
    h.act = { kind: 'rise', t: 0, hitAt: 0, fired: true, freeAt: 1, dur: 1, dir: 1.57, pose: 'down', step: 0, lunge: 0, lungeT: 0 };
    this.fx({ k: 'revive', x: h.x, y: h.y });
  }
  drink(): void {
    const h = this.hero;
    const well = () => h.hp >= this.stats.hp-1 && h.statuses.rot <= 0 && h.statuses.burn <= 0;
    if (h.flasks <= 0 || well() && !canShare(this)) { this.fx({ k: 'deny', x: h.x, y: h.y, text: h.flasks <= 0 ? 'flask' : 'full' }); return; }
    if (h.act && !h.act.fired) return;
    h.act = { kind: 'drink', t: 0, hitAt: 0.22, fired: false, freeAt: 0.3, dur: 0.42, dir: h.aim, pose: 'drink', step: 0, lunge: 0, lungeT: 0, fire: () => {
      // 口をつける前に火が消えたり、薬を分ける最後の仲間が倒れたりした時は使わない。
      if (well() && !canShare(this)) return;
      h.flasks--;
      if (this.duel) this.duel.drinks++;
      this.relics.prayers.taste(this);
      const n = shareDose(this, this.stats.hp * 0.42 * (1 + this.stats.heal / 100));
      let left = 8;
      h.hp = Math.min(this.stats.hp, h.hp + n * 0.4);
      const step = (): void => { if (h.dead > 0) return; h.hp = Math.min(this.stats.hp, h.hp + (n * 0.6) / 8); if (--left > 0) this.after(0.15, step); };
      this.after(0.15, step);
      soothe(h);
      this.fx({ k: 'heal', x: h.x, y: h.y, n });
      virtueFlask(this);
    } };
  }
  /** 気力の肩代わりや着替えがある。今の装備での費用を引き直さない。 */
  refund(c: Cast): void {
    const { paid } = c, h = this.hero;
    if (!c.first || !paid || paid.returned) return;
    paid.returned = true;
    h.spirit = Math.min(this.stats.spirit, h.spirit + paid.spirit);
    h.hp = Math.min(this.stats.hp, h.hp + paid.hp);
    h.cds[c.id] = 0.3;
  }
  /** 灯がまわりを巡っているか。 */
  lit(): boolean { return this.orbs.some((o) => !o.satellite && o.fuel.some((n) => n > 0)); }
  /** 巡る灯を、狙った所へ投げつける。残り火の多い灯ほど強く当たる。 */
  throwLamps(ax: number, ay: number): void {
    if (moveWatch(this, ax, ay)) return;
    // 灯を身にまとう時と、狙って放つ時は別の一手。
    const h = this.hero, supply = { spent: false }; let n = 0;
    for (const o of this.orbs) {
      if (o.satellite) continue;
      o.fuel.forEach((left, i) => {
        if (left <= 0) return;
        const { x, y } = lampAt(this, o, i);
        if (o.hit.kindle && this.patches.length) this.lightOil(circle(x, y, 11));
        this.after(n++ * 0.045, () => { const d = Math.atan2(ay - y, ax - x); this.shoot({ team: 'hero', x, y, z: 14, vx: Math.cos(d) * 470, vy: Math.sin(d) * 470, r: 10 * o.r / LAMP_RADIUS, hit: { ...o.hit, supply, dmg: o.hit.dmg * (0.8 + left * 0.45), far: false, push: 130, poise: 20, stop: 3 }, life: 0.75, pierce: 0, chain: 0, ret: false, look: 'lamp', home: 2.5 }); });
      });
    }
    this.orbs = this.orbs.filter(o => o.satellite);
    this.fx({ k: 'sendoff', art: 'sending', x: h.x, y: h.y, a: Math.atan2(ay - h.y, ax - h.x) });
  }
  /** 穢れの衣を脱ぐ：まわりの敵に溜まった腐りが、一度に弾ける。 */
  shed(): void {
    const t = this.toggles.shroud, h = this.hero; if (!t) return;
    delete this.toggles.shroud;
    for (const f of this.foesNear(h.x, h.y, t.r * 1.15 + 20)) if (f.state !== 'dead' && f.rotT > 0 && f.rot > 0 && hypot(f.x - h.x, f.y - h.y) < t.r * 1.15 + f.r && this.zone.sees(h.x, h.y, f.x, f.y)) { const d = f.rot * f.rotT * 0.8 + t.hit.dmg; f.rot = 0; f.rotT = 0; f.rotKit = undefined; this.fx({ k: 'gore', art: 'shadowBurst', x: f.x, y: f.y, r: 30, type: 'taint' }); hitFoe(this, f, { kit: t.hit.kit, dmg: d, type: 'taint', far: true, skill: 'shroud', push: 80, poise: 26, stop: 3 }, h.x, h.y); }
  }
  toggle(name: string, o: { r: number; hit: Hit; hp: number }): void { this.toggles[name] = { ...o, tick: 0 }; }
  shoot(o: Omit<Shot, 'id' | 't' | 'back' | 'seen'>): Shot {
    const s: Shot = { ...o, id: this.nextId(), t: 0, back: false, seen: new Set() };
    this.shots.push(s);
    if(this.errands.size && s.team==='hero')this.errands.get('witness')?.rule?.imitate?.(this,s,s.hit);
    return s;
  }
  patch(kind: Patch['kind'], x: number, y: number, r: number, life: number, hit: Hit, every: number, follow = false, tide?: Patch['tide']): Patch {
    // 同じ所に同じ物を重ねない（重ねると一か所の傷だけが際限なく増える）。
    const old = this.patches.find((p) => p.team === 'hero' && p.kind === kind && !p.molt && !!hit.ground === !!p.hit.ground && hypot(p.x - x, p.y - y) < Math.min(r, p.r) * 0.55 && p.follow === follow && !p.tide && !tide && !!p.hit.hazard === !!hit.hazard && p.hit.facility === hit.facility && p.hit.screen === hit.screen);
    if (old) {
      old.t = 0; old.life = Math.max(old.life, life); old.r = Math.max(old.r, r);
      if (hit.dmg > old.hit.dmg) old.hit = hit;
      if (old.r > 32) old.furrow = undefined;
      return old;
    }
    const patch: Patch = { id: this.nextId(), kind, team: 'hero', x, y, r, t: 0, life, hit, every, tick: 0.05, follow, tide };
    this.patches.push(patch);
    if (kind === 'fire') this.igniteAt(x, y, r, hit.ground && !hit.facility, hit.hazard ? null : hit.kit);
    return patch;
  }
  foePatch(kind: 'fire' | 'rot', x: number, y: number, r: number, life: number, dmg: number, from?: number): void {
    if (this.patches.some((p) => p.team === 'foe' && p.kind === kind && hypot(p.x - x, p.y - y) < Math.min(r, p.r) * 0.6)) return;
    this.patches.push({ id: this.nextId(), from, kind, team: 'foe', x, y, r, t: 0, life, hit: { dmg, type: kind === 'fire' ? 'fire' : 'taint' }, every: 0.5, tick: 0.35 });
  }
  /** 染みの油は置いた手で燃え、油を浴びた敵は火を当てた一撃で燃える。
   *  地形や施設の火は null。主人公が身に着けた品や能力を借りない。 */
  igniteAt(x: number, y: number, r: number, floor = false, kit: AttackKit | null = this.kit): void {
    const s = circle(x, y, r);
    if (this.relics.alchemy.fuses.length) this.relics.alchemy.light(this, s, floor);
    this.lightOil(s, s, floor);
    for (const f of this.foesNear(x, y, r)) if (f.oil > 0 && f.state !== 'dead' && this.zone.sees(x, y, f.x, f.y)) {
      if (floor && (f.z > 12 || freeFraction(this,x,y,f.x-x,f.y-y,true) < 1)) continue;
      f.oil = 0; this.ignite(f, kit);
    }
    for (const k of this.kegs) if (hypot(k.x - x, k.y - y) < r + 10 && this.zone.sees(x,y,k.x,k.y) && (!floor || freeFraction(this,x,y,k.x-x,k.y-y,true) === 1)) k.t = Math.min(k.t, 0.08);
  }

  /** 地面の油に着火する。武器は振った範囲、矢は飛んだ場所、鐘は鳴る瞬間にだけ接触する。
   *  一撃の角度・幅を保つ。敵が油を浴びているときは hitFoe が別に扱う。 */
  private lightOil(s: Shape, from: { x: number; y: number } = s, ground = false): void {
    for (const p of this.patches) {
      if (p.kind !== 'oil' || !inShape(s, p.x, p.y, p.r) || !this.zone.sees(from.x, from.y, p.x, p.y)) continue;
      if (ground && freeFraction(this, from.x, from.y, p.x-from.x, p.y-from.y, true) < 1) continue;
      p.kind = 'fire'; p.t = 0; p.life = 5; p.every = 0.45; p.tick = 0.1;
      // 油を置いた手と、火を移した手は別。塗り重ねた同じ染みは先に置いた油が残る。
      const kit = p.hit.hazard ? null : p.hit.kit ?? this.kit;
      const d = (kit ? this.power('fire', 'fire', ['patch', 'area'], kit) : weaponPower(this.zoneLevel())) * 0.8;
      if (!kit) {
        // 酒蔵の樽から漏れた油は、誰が火を投じても両側を焼く。炎に変わっても罠の印を落とさない。
        p.hit = { dmg: d, type: 'fire', far: true, burn: d * 0.52, poise: 3, hazard: true };
      } else p.hit = { kit, dmg: d, type: 'fire', far: true, burn: d * 0.6, poise: 3, skill: 'oil' };
      if (p.furrow === undefined) this.fx({ k: 'blast', art: kit ? 'oilpool' : undefined, x: p.x, y: p.y, r: p.r, type: 'fire' });
      const { x: qx, y: qy, r: qr } = p; this.after(0.12, () => this.igniteAt(qx, qy, qr, true, kit));
    }
  }
  private oilFire?: OilFire;
  ignite(f: Foe, kit: AttackKit | null = this.kit): void {
    if (this.oilFire?.tick !== this.tick) {
      const wave = this.oilFire = new OilFire(this.tick);
      this.after(0.1, () => {
        if (this.oilFire === wave) this.oilFire = undefined;
        wave.spread(this);
      });
    }
    this.oilFire.kindle(this, f, kit);
  }
  trap(x: number, y: number, r: number, life: number, look: string, fire: Trap['fire']): Trap {
    if (this.traps.length > 11) this.traps.shift()!.life = -1;
    const t = { id: this.nextId(), x, y, r, t: 0, life, look, fire };
    this.traps.push(t); return t;
  }
  lob(x0: number, y0: number, x1: number, y1: number, look: string, done: () => void): void { const d = hypot(x1 - x0, y1 - y0); this.lobs.push({ x0, y0, x1, y1, t: 0, dur: 0.14 + d / 900, look, done }); }
  /** 本体を倒しても残る一撃。最後の一人を倒した時、着弾までは修理や報酬に移らない。 */
  pendingStrike(f: Foe, strike: () => void): () => void {
    const raid = f.horde && this.horde;
    if (!raid) return strike;
    raid.pending++;
    return () => {
      raid.pending--;
      if (this.horde === raid) strike();
    };
  }
  foeLob(f: Foe, x: number, y: number, look: string, t: number, hit: (approach?: import('./approach').Footfall[]) => void,
    release?: { x: number; y: number; z: number }): void {
    const approach = this.horde?.approaches.release(f);
    const done = this.pendingStrike(f, () => hit(approach));
    this.lobs.push({ from: f.id, x0: release?.x ?? f.x, y0: release?.y ?? f.y, z0: release?.z, x1: x, y1: y, look, t: 0, dur: t, done });
  }
  keg(x: number, y: number, t: number, fire: Keg['fire'], loose = false): void { this.kegs.push({ id: this.nextId(), x, y, t, fire, loose }); }
  summon(kind: string, x: number, y: number, life: number, hit: Hit, hp: number, role?: Ally['role']): Ally {
    const p = this.zone.near(x, y, 5);
    if (kind === 'shade' || kind === 'thrall') {
      const family = this.allies.filter(a => a.kind === kind);
      if (family.length >= (kind === 'shade' ? 5 : 9)) this.allies.splice(this.allies.indexOf(family[0]), 1);
    }
    if (kind === 'decoy') this.allies = this.allies.filter((a) => a.kind !== 'decoy' || a.role !== role);
    const a: Ally = { id: this.nextId(), kind, ...(role ? { role } : {}), x: p.x, y: p.y, heading: this.hero.aim, hp, max: hp, t: 0, life, hit: { ...hit, far: true }, cd: 0.3, pose: kind === 'thrall' ? 'emerge' : 'idle', poseT: 0, poseDur: 0.5, moving: false, walk: 0, speed: kind === 'shade' ? 118 : 96, reach: kind === 'shade' ? 38 : 26, r: 7 };
    this.allies.push(a);
    this.fx({ k: 'summon', x: p.x, y: p.y, text: kind });
    return a;
  }
  /** 主の大技が、立っている物（絞首台・柱など）を折る。折った数を返す。 */
  smash(s: Shape): number {
    const z = this.zone; let n = 0;
    for (let i = z.posts.length - 1; i >= 0; i--) { const p = z.posts[i]; if (!inShape(s, p.x, p.y, p.r || 14)) continue;
      const material = debrisOf(p), variant = p.variant;
      z.fell(p); n++;
      this.fx({ k: 'postfell', x: p.x, y: p.y, r: 46, text: material, a:p.rot, n:variant, type:p.kind });
    }
    return n;
  }
  /** (x, y) から dir へ、reach の内でいちばん手前にある立っている物。 */
  postOn(x: number, y: number, dir: number, reach: number, w = 8): { p: Prop; d: number } | null {
    let best: { p: Prop; d: number } | null = null; const c = Math.cos(dir), n = Math.sin(dir);
    for (const p of this.zone.posts) { if (p.flat) continue; const dx = p.x - x, dy = p.y - y, d = dx * c + dy * n; if (d > 0 && d < reach && Math.abs(-dx * n + dy * c) < w + (p.r || 14) && (!best || d < best.d)) best = { p, d }; }
    return best;
  }
  landHit(s: Shape, h: Hit, shot?: Shot, aim?: { from?: { x: number; y: number }; alongGround?: boolean }): void {
    if (this.boss?.unravel && (h.basic || h.skill) && !h.quiet && !h.far) this.boss.unravel(s,h);
    if (h.kindle && this.patches.length) this.lightOil(s, aim?.from, aim?.alongGround || h.ground);
    if(this.errands.size && !shot)this.errands.get('witness')?.rule?.imitate?.(this,s,h);
    const { iron, alchemy } = this.relics;
    if (h.basic && (this.kegs.length || alchemy.fuses.length || iron.tongue)) {
      const dir = shot ? Math.atan2(shot.vy, shot.vx) : s.shape === 'arc' || s.shape === 'line' ? s.dir : this.hero.aim;
      if (this.kegs.length || alchemy.fuses.length) alchemy.kick(this, s, dir);
      if (iron.tongue) iron.knock(this, s, dir);
    }
    this.mech?.blow?.(this, s, h, shot);
    this.company?.rule?.blow?.(this,s,h,shot);
  }
  breakPots(s: Shape): void {
    const z = this.zone;
    for (let i = z.pots.length - 1; i >= 0; i--) {
      const p = z.pots[i];
      if (Math.abs(p.x - s.x) > s.r + 20 || Math.abs(p.y - s.y) > s.r + 20 || !inShape(s, p.x, p.y, 7)) continue;
      z.pots.splice(i, 1);
      this.fx({ k: p.kind === 'pot' ? 'potbreak' : 'cratebreak', x: p.x, y: p.y });
      if (this.rng.chance(0.3)) this.dropMat(p.x, p.y, this.rng.pick<Mat>(p.kind === 'pot' ? ['dust', 'stone'] : ['wood', 'iron']), this.rng.int(1, 3));
      else if (this.rng.chance(0.035)) this.dropItem(p.x, p.y, makeItem(this.rng, { level: this.zoneLevel() }));
    }
  }

  // ───── 敵の働き

  wake(f: Foe): void { wakePack(this, f); }
  stopScript(f: Foe): void {
    if (f.hunt) this.errands.get(f.hunt)?.rule?.interrupt?.();
    if (f.spine) f.cds.live=0;
    if (f.carving) delete f.carving;
    if (f.unravel) delete f.unravel;
    f.preparing = undefined; f.script = null; f.wait = 0; f.guard = 0; f.hidden = false; f.immune = Math.min(f.immune, 0.05);
    if (f.kind !== 'crow' && f.kind !== 'boglight' && f.kind !== 'kite') f.z = 0;
    if (f.kind === 'penitent') f.cds.vow = 0;
    if (f.kind === 'leech') f.cds.hold = 0;
    // 崩された敵の予兆は消える（もう打ってこない）。
    if (this.tells.some((t) => t.foe === f.id)) this.tells = this.tells.filter((t) => t.foe !== f.id);
  }
  /** 大技の兆しを地に置く。yield で待つ攻撃には敵の停止・減速・中断が及ぶ。
   * loose は after で独立して落ちてくる物や、敵から離れた波だけ。安全地帯も攻撃と同じ時を使う。
   * ふつうの一打は omen に null を渡し、構えで読ませる。 */
  tell(f: Foe | null, s: Shape, dur: number, loose = false, safe = false, omen: Omen | null = safe ? 'safe' : OMENS[f?.kind ?? ''] ?? 'crack'): Tell { const t: Tell = { id: this.nextId(), foe: loose || !f ? 0 : f.id, from: f?.id, shape: s.shape, x: s.x, y: s.y, dir: s.dir, r: s.r, w: s.w, t: 0, dur, ...(f ? { by: f.kind } : {}), ...(safe ? { safe } : {}), ...(omen ? { omen } : {}), ...(f?.kind === 'crow' ? { cast: 'bird' as const } : f?.kind === 'werewolf' ? { cast: 'beast' as const } : {}) }; this.tells.push(t); return t; }
  /** 振り下ろす時の手元が起点になる攻撃だけ。設置・落石・飛び込みの着地点は動かさない。 */
  held(f: Foe, s: Shape, dur: number, omen?: Omen | null): Tell {
    const t = this.tell(f, s, dur, false, false, omen);
    t.grip = { x: s.x - f.x, y: s.y - f.y };
    return t;
  }
  foeShot(f: Foe, dir: number, speed: number, dmg: number, type: Wound, look: string, o: { home?: number; slow?: number; rot?: number; burn?: number; r?: number; push?: number } = {}): void {
    const u = Math.cos(dir), v = Math.sin(dir);
    const draw = contact(this,'foe',f.x,f.y,u*8,v*8) ? 0 : 8;
    this.shots.push({ id: this.nextId(), team: 'foe', x: f.x + u*draw, y: f.y + v*draw, z: 13, vx: u * speed, vy: v * speed, r: o.r ?? 5, hit: { dmg, type, ...(o.push ? { push:o.push } : {}), ...(o.slow ? { slow: o.slow } : {}), ...(o.rot ? { rot: o.rot } : {}), ...(o.burn ? { burn: o.burn } : {}) }, t: 0, life: 420 / speed, pierce: 0, chain: 0, ret: false, back: false, look, home: o.home ?? 0, seen: new Set(), from: f.id, raider: f.horde ? f : undefined, approach: this.horde?.approaches.release(f),
      nock: f.horde && !o.home && look === 'foearrow' ? { x:f.x, y:f.y } : undefined });
    this.fx({ k: 'foeshot', x: f.x, y: f.y, a: dir, text: look });
  }
  /** 遠くの眠った隊まで数えると、広い区画ほど笛や旗が働かない。起き上がり中の援軍は含める。 */
  inBattle(at?: { x: number; y: number }, reach = 540): number {
    let n = 0;
    for (const q of this.foes) if (q.hp > 0 && q.state !== 'sleep' && q.state !== 'dead' && (!at || Math.hypot(q.x - at.x, q.y - at.y) < reach)) n++;
    return n;
  }
  /** 地から起き上がらせる。呼ばれた者は経験も物も持たない（呼ばせ続ける稼ぎを作らない）。 */
  rise(kind: string, x: number, y: number, level: number, by?: Foe, quick = false, origin: 'fixed' | 'nearby' = 'fixed'): Foe {
    const p = this.zone.near(x, y, 5);
    const f = makeFoe(this, kind, p.x, p.y, level, { horde: by?.horde, caller: origin === 'nearby' ? by : undefined });
    f.state = 'rise'; f.stateT = quick ? 0.8 : 1.1; f.pose = 'emerge'; f.poseDur = f.stateT; f.immune = 0;
    if (by) { f.pack = by.pack; f.noLoot = true; }
    if ((this.horde ? this.foes.length : this.inBattle()) >= FOE_CAP) return f;
    this.foes.push(f);
    this.fx({ k: 'rise', x: f.x, y: f.y });
    return f;
  }
  /** 主の初めの体力。支える者（wing.ts）を先に倒していれば、その分だけ欠けている。 */
  bossFull(f: Foe): number { return f.max * (this.flags[`won:${this.zone.id}/wing`] ? 1 - WING_CUT : 1); }
  /** 別の一団や地形の予兆だけを消してしまうと、見えない攻撃が残る。 */
  private endBoss(f: Foe, slain: boolean): void {
    const ended = new Set([f.id]);
    if (f.pack) for (const q of this.foes) if (q.pack === f.pack && q !== f) {
      ended.add(q.id);
      if (q.state === 'dead') continue;
      q.hp = 0; q.state = 'dead';
      if (slain) this.fx({ k: 'vanish', x: q.x, y: q.y });
    }
    this.boss = null; this.duel = undefined;
    this.queue = this.queue.filter(q => !q.by || !ended.has(q.by.id));
    this.tells = this.tells.filter(t => !ended.has(t.from ?? t.foe));
    this.patches = this.patches.filter(p => p.team !== 'foe' || !p.from || !ended.has(p.from));
    this.shots = this.shots.filter(s => s.team !== 'foe' || !s.from || !ended.has(s.from));
    this.lobs = this.lobs.filter(s => !s.from || !ended.has(s.from));
  }
  /** 仕切り直しでは主の傷と拘束も癒える。初めの登場や支えを崩した効果は戻さない。 */
  bossReset(f: Foe): void {
    this.stopScript(f);
    f.x = f.homeX; f.y = f.homeY; f.hp = this.bossFull(f); f.phase = 0;
    f.delays.used.length = 0; f.recognized = undefined;
    f.delays.recover = f.spotted = f.inSight = f.driven = f.reroute = 0;
    f.cds = f.cds.arrived === undefined ? {} : { arrived: 0 };
    f.bleed = f.bleedT = f.rot = f.rotT = f.burn = f.burnT = 0;
    f.bleedKit = f.rotKit = f.burnKit = undefined;
    f.oil = f.root = f.slow = f.mark = f.guard = f.away = f.out = f.vx = f.vy = 0;
    f.detour = f.homeward = f.crossing = undefined; f.checkTurn = false;
    f.state = 'sleep'; f.think = 1; f.pose = 'idle'; f.moving = false;
    f.poise = f.poiseMax; f.speed = FOES[f.kind].speed;
    this.endBoss(f, false);
    this.fx({ k: 'bossreset', x: f.x, y: f.y });
  }
  onFoeDead(f: Foe): void {
    this.mech?.dead?.(this, f);
    if (f.hunt) huntDown(this, f);
    if (this.company?.group.includes(f)) this.company.rule?.fall?.(this,f);
    if (f.rank === 3 && f.boss) { this.tally.bosses++; onBossDead(this, f); this.endBoss(f, true); }
    if (f.rank === 2 && !f.horde) { const q = { x: f.x, y: f.y, n: f.level }; (this.named[this.zone.id] ??= []).push(q); this.drops.push({ id: this.nextId(), ...q, t: 0, key: 'remains' }); }
    if (f.pack && !f.horde && !this.waking.has(f.pack) && !this.foes.some((q) => q !== f && q.pack === f.pack && q.state !== 'dead' && !q.noLoot)) {
      const i = f.pack - 1, p = this.zone.packs[i];
      (this.cleared[this.zone.id] ??= {})[i] = this.day;
      if (this.sighting?.index === i) claim(this,this.sighting,f,f.level);
      if (p?.guard) {
        this.flags[`won:${p.guard}`] = 1;
        this.fx({ k: 'guarddown', x: f.x, y: f.y, text: p.guard });
        this.mech?.won?.(this, p.guard);
        if (p.guard === `${this.zone.id}/wing`) {
          // 主を討った後の再訪では、変わりようのない戦いの助言を出さない。
          if (this.zone.packs.some(q => q.boss && !this.flags['slain:' + q.boss])) this.note(WINGS[this.zone.id].fell, 'place');
          for (const q of this.foes) if (q.boss && q.state === 'sleep') q.hp = this.bossFull(q);
        }
      }
    }
  }

  // ───── 得る物

  luck(): number { return this.stats.luck / 100 + HARDNESS[this.hard].luck + depthFactor(this.depth) * DEPTH.luck; }
  gainXp(n: number): void {
    if (this.level >= LEVEL_CAP) return;
    // 弱い区画では、経験が少しずつ減る（同じ場所を回るより、先へ進む方が早い）。
    const gap = this.level - this.zoneLevel();
    this.xp += n * (gap > 1 ? Math.max(0.1, 1 - (gap - 1) * 0.22) : gap < -2 ? 1.15 : 1);
    while (this.level < LEVEL_CAP && this.xp >= xpNeed(this.level)) {
      this.xp -= xpNeed(this.level); this.level++;
      const talent = grantPoint(this);
      computeStats(this); this.hero.hp = this.stats.hp; this.hero.spirit = this.stats.spirit; rescale(this);
      this.fx({ k: 'levelup', x: this.hero.x, y: this.hero.y, n: this.level, talent });
    }
  }
  private scatter(x: number, y: number): { x: number; y: number } { const a = this.rng.range(0, 6.283), d = this.rng.range(8, 26); return this.zone.near(x + Math.cos(a) * d, y + Math.sin(a) * d, 4, 60); }
  dropItem(x: number, y: number, item: Item, first = false): void {
    const p = this.scatter(x, y);
    if (item.unique) {
      this.found.add(item.unique);
      // 地に置いた時点で記録する。まだ拾っていない品も移動と記録の際には袋に入る。
      const seen = this.relicGifts[item.unique] ??= [];
      for (const id of item.virtues) if (!seen.includes(id)) seen.push(id);
    }
    this.drops.push({ id: this.nextId(), ...p, t: 0, item, n: 1, ...(first ? { first } : {}) });
    this.fx({ k: 'itemdrop', x: p.x, y: p.y, n: item.rank, text: rareFind(item) ? 'rare' : undefined });
  }
  dropMat(x: number, y: number, mat: Mat, n: number): void { const p = this.scatter(x, y); this.drops.push({ id: this.nextId(), ...p, t: 0, mat, n }); }
  dropOrb(x: number, y: number): void { const p = this.scatter(x, y); this.drops.push({ id: this.nextId(), ...p, t: 0, n: 1, orb: this.rng.chance(0.35) ? 'flask' : 'hp' }); }
  dropUnique(x: number, y: number): void { dropUnique(this, x, y, this.zoneLevel()); }

  private updateDrops(dt: number): void {
    const h = this.hero;
    if (!this.drops.length) return;
    let gone = false;
    for (const d of this.drops) {
      d.t += dt;
      if (d.key || h.dead > 0 || d.t < 0.45) continue;
      const q = hypot(d.x - h.x, d.y - h.y), pull = d.first ? 480 : d.mat || d.orb ? 74 : 30;
      if (q < pull) { const v = Math.min(q, (d.first ? 326 : d.mat || d.orb ? 260 : 200) * dt); d.x += ((h.x - d.x) / Math.max(1, q)) * v; d.y += ((h.y - d.y) / Math.max(1, q)) * v; }
      if (q < 13) { this.take(d); d.t = -1; gone = true; }
    }
    if (gone) this.drops = this.drops.filter((d) => d.t >= 0);
  }
  /** 素材を得る。本拠地では、そのまま蔵に入る。 */
  gain(m: Mat, n: number): void { (this.zone.id === 'home' ? this.store : this.bag)[m] += n; }
  private take(d: Drop): void {
    const h = this.hero;
    if (d.mat) { this.gain(d.mat, d.n); this.fx({ k: 'takemat', x: h.x, y: h.y, n: d.n, text: d.mat }); }
    if (d.item) { this.addItem(d.item); this.fx({ k: 'takeitem', x: h.x, y: h.y, n: d.item.rank, id: d.item.id }); }
    if (d.orb === 'hp') { this.heal(this.stats.hp * 0.14); this.gainSpirit(14); } else if (d.orb) { h.flasks = Math.min(this.stats.flask, h.flasks + 1); this.fx({ k: 'takeflask', x: h.x, y: h.y }); }
  }
  /** 持ち物の番号。題の裏や早送りの舞台にも別の Game があるので、世界ごとに数える。 */
  itemSeq = 1;
  /** 並にも未経験の型がある。拾った瞬間や移動時に分解せず、袋でまとめて選ばせる。 */
  addItem(it: Item): void {
    it.id = this.itemSeq++;
    this.items.push(it);
  }
  salvage(it: Item): void {
    const i = this.items.indexOf(it);
    if (i < 0 || it.lock || this.reserved.has(it.id)) return;
    this.items.splice(i, 1);
    if (it.taint) this.taints.push(it.taint);
    const { dust, iron } = materialsOf(it);
    this.store.dust += dust; this.store.iron += iron;
  }
  equip(it: Item, slot?: SlotName): void {
    const to = slot ?? slotFor(this.gear, it), i = this.items.indexOf(it);
    if (i < 0 || !SLOTS.some(s => s.slot === to && s.kind === it.kind)) return;
    this.items.splice(i, 1);
    const old = this.gear[to]; if (old) this.items.push(old);
    this.gear[to] = it; it.seen = true;
    this.equipmentChanged(to==='body',to==='weapon' ? old : null);
  }
  changeOutfit(index: number, abilities = true): boolean {
    const next = fitOutfit(this,index,abilities);
    if (!next || next.wearing && next.trained) return false;
    this.points = next.points;
    this.talents = next.talents;
    if (this.hero.buffer?.kind === 'skill') this.hero.buffer = null;
    this.dress(next.gear, next.skills);
    return true;
  }
  equipPair(a: Item, b: Item, hand?: 'ring1' | 'ring2'): boolean {
    const next = fitPair(this, a, b, hand);
    if (!next?.changed.length) return false;
    this.dress(next.gear);
    return true;
  }
  private dress(gear: Game['gear'], skills?: Game['skillBar']): void {
    // 先に全ての品と振った点を確かめ、一回で着替える。指輪や能力を一つずつ外した
    // 途中の体力上限で、まだ使える体力、薬や回避を切り捨てない。
    const old = this.gear, wearing = new Set(Object.values(gear));
    this.items = this.items.filter(it => !wearing.has(it));
    for (const it of Object.values(old)) if (!wearing.has(it)) this.items.push(it);
    for (const it of wearing) it.seen = true;
    this.gear = gear;
    this.equipmentChanged(old.body!==gear.body,old.weapon!==gear.weapon ? old.weapon : null,skills);
  }
  private equipmentChanged(body: boolean, old: Item | undefined | null, skills?: Game['skillBar']): void {
    if (body) { delete this.hero.buffs.anchored; delete this.hero.buffs.stitch; }
    if (old !== null) {
      // 袋を閉じる前に同じ一本へ戻すこともできる。手放した時点で構えと次の一手を解く。
      this.queue = this.queue.filter(q => !q.held);
      this.braced = undefined;
      delete this.hero.buffs.emberTrail;
      delete this.hero.buffs.pursuit;
      delete this.hero.buffs.retort;
      delete this.hero.buffs.block;
      this.relics.keeps.hook = this.relics.keeps.skep = null;
      this.relics.iron.mill = null;
      switchWeapon(this, old,skills);
    } else if (skills) {
      this.skillBar = skills;
      dropUnusedToggles(this);
    }
    computeStats(this);
    this.fx({ k: 'equip', x: this.hero.x, y: this.hero.y });
  }
  refresh(): void { computeStats(this); }

  // ───── 触れる・話す・道

  private updateUse(it: Intent, dt: number): void {
    const h = this.hero, z = this.zone;
    this.near = null;
    if (h.dead > 0) return;
    let bd = 1e9;
    for (const s of z.spots) { const d = hypot(s.x - h.x, s.y - h.y); if (d < s.r + 8 && d < bd && spotShown(this, s) && !(s.kind === 'rest' && pressed(this))) { bd = d; this.near = { spot: s }; } }
    for (const d of this.drops) if (d.key) {
      const q = hypot(d.x - h.x, d.y - h.y);
      // 舟から引き上げた荷は乗り場と同じ位置。距離が同じなら拾ってから乗る。
      if (q < 30 && (q < bd || q === bd && d.key === 'lost')) { bd = q; this.near = { drop: d }; }
    }
    if (z.id === 'home' && !pressed(this)) for (const b of this.structs) if (b.kind === 'smithy' || b.kind === 'herbs' || b.hp <= 0) { const d = hypot(b.x - h.x, b.y - h.y) - b.r * 0.6; if (d < 24 && d < bd) { bd = d; this.near = { struct: b }; } }
    for (const p of z.portals) { const d = hypot(p.x - h.x, p.y - h.y); if (d < p.r && d < bd) { bd = d; this.near = { portal: p }; } }
    if (this.recall > 0) {
      // 門へ帰る：動く・打たれると途切れる。
      if (h.moving || h.act || h.lastHitT < 0.3 || this.boss) {
        this.recall = 0;
        this.fx({ k: 'recallstop', x: h.x, y: h.y });
        this.note(this.boss ? '主と戦う間は帰れない。' : h.lastHitT < 0.3 ? '打たれて、帰り道が閉じた。' : '門へ帰るには、手を止めて立ち止まる。');
      } else if (reached(dt, this.recall)) {
        this.recall = 0; this.enter('home'); return;
      } else this.recall -= dt;
    }
    if (this.flaskT > 0) this.flaskT -= dt;
    if (it.use && !this.useHeld && this.near && !(h.act && h.act.kind !== 'attack')) {
      if (this.near.portal) this.travel(this.near.portal);
      else if (this.near.drop) this.takeKey(this.near.drop);
      else if (this.near.struct) { const b = this.near.struct; this.ask({ kind: b.hp <= 0 ? 'build' : b.kind === 'smithy' ? 'smith' : 'herbs', id: String(b.id) }); }
      else if (this.near.spot) useSpot(this, this.near.spot);
    }
    this.useHeld = it.use;
    // 主の間に踏み込んだ。
    if (!this.boss) {
      const b = this.foes.find(f => f.boss && f.state !== 'sleep' && f.state !== 'dead' && !f.horde);
      if (b?.boss) {
        this.boss = b;
        this.duel = beginDuel(this);
        this.tracks[b.boss] = this.zone.id;
        this.fx({ k:'bossstart', x:b.x, y:b.y, text:b.boss });
      }
    }
  }
  private useHeld = false;
  private takeKey(d: Drop): void {
    if (d.key === 'lost' && this.lost) { for (const k in this.lost.mats) this.bag[k as Mat] += this.lost.mats[k as Mat]; this.lost = null; this.fx({ k: 'takemat', x: d.x, y: d.y, n: 1, text: 'lost' }); } else if (d.key === 'remains') { this.ask({ kind: 'remains', id: 'named', data: String(d.id) }); return; }
    this.drops.splice(this.drops.indexOf(d), 1);
  }
  travel(p: Portal): void {
    const why = usablePortal(this, p);
    if (why) { this.note(why, 'info'); return; }
    this.enter(p.to, p.at);
  }
  startRecall(): void {
    if (this.zone.id === 'home' || this.recall > 0 || this.hero.dead > 0) return;
    if (this.boss) { this.note('主と戦う間は帰れない。'); return; }
    this.recall = RECALL_TIME;
    this.fx({ k: 'recall', x: this.hero.x, y: this.hero.y });
  }
  dark(): number { return Math.max(this.zone.dark, darkness(this.time)); }
}
export { BUILD_REACH, DUSK, foeDmg, SKILLS, type BuildKind };
