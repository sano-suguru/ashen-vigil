// 画面の上の情報と、開いて使う画面。Game の値を読み、変える時は規則の関数（craft・base・learn など）だけを呼ぶ。
import { atDoor, showOrder } from './deliveries';
import { TOKENS } from '../game/orders';
import type { Wish } from '../game/leads';
import { tryPair, type PairChoice } from './try-pair';
import { outfitBook } from './outfits';
import { bossPoise } from '../game/matchup';
import { canShare } from '../game/warband';
import { ORIGINS } from '../game/origins';
import type { Ask, Game } from '../game/game';
import type { BuildKind, Foe, Fx, Item, SlotName, StatKey, Structure } from '../game/types';
import { FAMILY_NAMES, WOUND_NAMES, type Mat } from '../game/types';
import { AFFIXES, affixName, affixText, alternatives, BASES, basicType, familyOf, inspected, matchingGear, plain, selectable, shownValue, itemName, patternName, samePattern, suitable, slotFor, SLOTS } from '../game/gear';
import { HANDS } from '../game/handling';
import { quiver } from '../game/javelins';
import { SKILLS } from '../game/skills';
import { VIRTUES, virtuesFor } from '../game/properties';
import { practiced, promptFor, taught, type Prompt } from '../game/guide';
import { waymarks } from './waymarks';
import { directions } from './trail';
import { lastOpponent } from '../game/return-trip';
import { lastDuel, review } from './duel';
import { baggage, darken, nearestPost } from './return-trip';
import { Pickups } from './pickups';
import { Quarry } from './quarry';
import { FOES } from '../game/foes';
import { earnsExtra, GIFTS, giftsOf, LAMP_MARK, spoilsOfRaid, TROPHY } from '../game/rewards';
import { affects, needsNeedle } from '../game/accessories';
import { knows, learnAt, setSkill, skillSlots } from '../game/learn';
import { pointTotal, TALENT_CAP, canDrop, canTake, dependsOnPoint, missingPoints, LINES, TALENT_LIST, TIER_NEED, lineCount, type Talent } from '../game/talents';
import { buildIcon, talentIcon } from './marks';
import { stainChoices } from './stains';
import { TAINTS } from '../game/taints';
import { UNIQUES } from '../game/uniques';
import { bind, commission, forge, forgeCost, orders, STALLS, unbind } from '../game/craft';
import { BUILDS, BUILD_KINDS, MAX_BUILD_LEVEL, upgradeCost, SALVAGE, fitted, localPart } from '../game/builds';
import { canSave } from '../game/save';
import { afford, repairAll, repairCost, upgrade } from '../game/base';
import { announced, comingCompany, flareCost, flareStart, LAST_CALL, SCATTERED, hordeKind, nextRoads, roadsTo, pressed } from '../game/hordes';
import { buildingTip, fieldNote, firstDefense, wardbook } from './wardbook';
import { FIRE_MAX, armed, COST } from '../game/kindling';
import { hourName, DAY_LEN, RECALL_TIME } from '../game/clock';
import { HARDNESS, LEVEL_CAP, LIMITED, LIMITS, xpNeed } from '../game/scale';
import { forecast } from '../game/skill-forecast';
import { payment, skillReady } from '../game/hero';
import { defenseClock, firstRoad, goal } from '../game/goals';
import { WORLD, levelFor } from '../game/places';
import { openHunts } from '../game/hunting';
import { BOSS_TAINT, buryBoss, bindBoss, affordable, posts, nextRite, settleNamed, talk, choose, type Said } from '../game/spots';
import { facedLords, fitsWish, huntClues, leadSlot } from '../game/leads';
import { sought, study } from './search';
import { refit, improvement } from './refit';
import { market } from './market';
import { familyMenu, bagPages, newFinds, type FindPosition, rack, details, replaced, checkScrap, compareCopies, estimate } from './inventory';
import { ledger } from './orders';
import { artButton, relicArts } from './relic-arts';
import { inscription, journal } from './journal';
import { NOTES, REMAINS } from '../game/story';
import { QUIET } from '../game/awaken';
import { BOSSES } from '../game/deep-bosses';
import { btn, cls, el, img, onChoice, text, width } from './dom';
import { baseIcon, itemArt, itemArtSmall, miscIcon, skillIcon } from './icons';
import { portrait } from './portrait';
import { memory } from './memories';
import { drainLevel, hasDrain } from '../game/draining';
import { Afflictions } from './afflictions';
import { Vessel } from './vessel';
import { affinity, faced } from '../game/matchup';
import { looseHint } from './giant-parts';
import { against, chooseFoe, fromStop, opponents, weakness } from './opponents';
import { charge, lampTarget, markArt, markedArt, skillPrice, spiritLine, spiritNumber } from './skill-support';
import { costRow, lockLabel, lastStandLine, itemCard, itemIcon, itemLabel, skillFacts, skillNote, skillText } from './describe';
import { returnIn } from '../game/foe-ai';
import { bearing, walkingArrow } from './north';
import { CAM_BASE } from '../game/constants';
import { MapView, mark, nightPin } from './map';
import { ACTIONS, buildKey, keyName, resetKeys, saveSettings, skillKeys, type Action, type Settings } from '../settings';

export interface UiHost {
  settings: Settings;
  applySettings(): void;
  showTrace(q: import('../game/approach').Incursion, floor: number): void;
  save(): boolean;
  readonly saveFailed: boolean;
  readonly conflict: boolean;
  readonly backupSlot: number;
  saveElsewhere(at: number): boolean;
  readonly temporary: boolean;
  quit(): void;
  sound(name: 'open' | 'close' | 'select' | 'deny'): void;
  ending(choice: 'sleep' | 'keep'): void;
}
type Page = 'gear' | 'skills' | 'talents' | 'outfits' | 'map' | 'notes';

// 射手や鳥を倒してから、灯に届く前の一瞬。もう何も飛んでいない時に空を警戒させない。
function lastHazard(g: Game): string {
  if (g.lobs.some(l => l.look === 'scree')) return '石が落ちてくる';
  if (g.lobs.some(l => l.look === 'bile')) return '胆汁が飛んでくる';
  if (g.horde?.pending) return '膨れ屍が破裂する';
  const s = g.shots.find(s => s.team === 'foe' && s.raider);
  if (!s) return '';
  return s.look === 'foearrow' ? 'まだ矢が飛んでいる' : '敵の弾が残っている';
}

const PAGES: readonly [Page, string, Action | null][] = [['gear', '装備', 'bag'], ['skills', '技', 'skills'], ['talents', '能力', 'talents'], ['outfits', '支度', null], ['map', '地図', 'map'], ['notes', '手記', null]];

/** 一点ずつ振れる能力は、一点分と既に積んだ分を同じ行で読めるようにする。 */
function talentBonus(t: Talent, n: number): HTMLElement {
  if (t.max === 1 || !t.stats?.length) return el('div', '', t.text);
  const rows = el('div', 'talent-bonus small', el('span', '', 'この能力'), el('span', '', '1点分'), el('span', '', '合計'));
  const add = (label: string, amount: number, suffix = '%') => {
    rows.append(el('span', '', label), el('span', '', `+${amount}${suffix}`),
      el('span', n ? 'gold' : '', n ? `+${n * amount}${suffix}` : `0${suffix}`));
  };
  if (t.flags?.armorpct) add('防御力', t.flags.armorpct);
  for (const [key,v] of t.stats) {
    const label = key === 'hpPct' ? '最大体力' : key === 'resist' ? '火・聖・穢れ耐性' : affixName(key);
    add(label, v, key === 'spirit' ? '' : '%');
  }
  return rows;
}

/** 画面幅で六人の並びは変わる。選択を替えるとボタン自体も入れ替わる。 */
function pickOrigin(panel: HTMLElement, code: string): boolean {
  if (code === 'Escape') { panel.querySelector<HTMLButtonElement>('button.return')?.click(); return true; }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(code)) return false;
  const faces = [...panel.querySelectorAll<HTMLButtonElement>('.cand button')];
  const actions = [...panel.querySelectorAll<HTMLButtonElement>('.body > button')];
  const last = actions.findIndex(b => b === document.activeElement);
  const n = faces.findIndex(b => b.classList.contains('sel'));
  if (n < 0 || !actions.length) return false;
  const row = faces.filter(b => b.offsetTop === faces[0].offsetTop).length;
  if (code === 'Tab' || (last >= 0 && code === 'ArrowDown')) {
    (actions[last + 1] ?? faces[n]).focus();
  } else if (last >= 0 && code === 'ArrowUp') {
    (actions[last - 1] ?? faces[n]).focus();
  } else if (code === 'ArrowDown' && n + row >= faces.length) {
    actions[0].focus();
  } else {
    const step = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : code === 'ArrowUp' ? -row : row;
    faces[(n + step + faces.length) % faces.length].click();
    panel.querySelector<HTMLElement>('.cand .sel')?.scrollIntoView({ block: 'nearest' });
  }
  return true;
}

export class Ui {
  readonly root = el('div', 'ui');
  readonly map = new MapView();
  g: Game | null = null;
  /** 開いている画面（開いている間、遊びの時は止まる）。 */
  private panel: HTMLElement | null = null;
  private redraw: (() => void) | null = null;
  private page: Page = 'gear';
  private talentAt = '';
  private outfitIndex = 0;
  private compareFoe = '';
  private pickSlot: SlotName = 'weapon';
  private pickItem: Item | null = null;
  private order: 'new' | 'rank' | 'lock' | 'weak' = 'new';
  private filters: string[] = [];
  private weaponKind = '';
  private recycle = new Set<number>();
  private reviewAt?: FindPosition;
  private trial?: PairChoice;
  private bagPage = 0;
  /** 試しに装備した後、袋の条件から外れた元の品にもすぐ戻れるようにする。 */
  private previous: Partial<Record<SlotName, Item>> = {};
  private pickSkill = 0;
  private forgeTab: 'make' | 'mend' | 'named' | 'bind' = 'make';
  private rack = { tab: 'on', page: 0 };
  private forgeBase = 'sword';
  private forgeMake = 0;
  private forgeGift = '';
  private speech: { name: string; lines: readonly string[]; i: number; x: number; y: number } | null = null;
  /** 建てる画面：置く物と向き。 */
  building: { kind: BuildKind; rot: number; moving?: Structure; trail?: number } | null = null;
  hover: Structure | null = null;
  why = '';
  private waitKey: Action | null = null;
  private lastText = '';
  private sideBySide = false;
  private comparison: Item | undefined;
  private hintSeconds = new Map<string, number>();

  private quarry = new Quarry();
  // タブを離れた時の自動保存失敗も、戻ってくるまで消えないようにする。
  private saveNotice = el('div', 'small down');
  private top = el('div', 'top'); private clock = el('div', 'clock'); private hour = el('span', ''); private alarm = el('span', ''); private goalE = el('div', 'goal'); private mats = el('div', 'mats');
  private side = el('div', 'side'); private placeE = el('div', 'place-name');
  private bars = el('div', 'dock'); private blood = new Vessel('blood'); private lamp = new Vessel('lamp'); private hpT = el('div', 'num hp'); private spT = el('div', 'num sp'); private xp = el('div', 'fill xp');
  private ailments = new Afflictions();
  private slots: { e: HTMLElement; im: HTMLImageElement; cd: HTMLElement; key: HTMLElement; n: HTMLElement; id: string }[] = [];
  private flask = el('div', 'slot flask', img(miscIcon('flask'))); private flaskN = el('div', 'n'); private lv = el('div', 'lv'); private sky = el('div', 'sky', el('i'));
  private coals = el('div', 'fill');
  private fire = el('div', 'coals sub', '守り火', el('div', 'fuel', this.coals), el('span', '', '攻撃を当てて補う'));
  private poiseFill = el('i', 'fill');
  private poiseName = el('span');
  private poise = el('div', 'poise sub', this.poiseName, el('div', 'poise-track', this.poiseFill));
  private notch = el('i', 'lamp-notch');
  private cost = el('div', 'burn-cost');
  private walking?: number;
  private departure = document.createElement('canvas');
  private inward = document.createElement('canvas');
  private big = el('div', 'bossbar'); private bigName = el('div', 'nm'); private bigFill = el('div', 'fill hp'); private bigLate = el('div', 'fill late'); private bigLag = 1; private bigNote = el('div', 'sub');
  private toast = el('div', 'toasts'); private pickups = new Pickups(); private prompt = el('div', 'prompt'); private say = el('div', 'speech iron');
  private hint = el('div', 'hint'); private build = el('div', 'buildbar'); private veil = el('div', 'veil'); private hurt = el('div', 'hurt'); private title = el('div', 'bigtitle');
  private late = 1; private lampLate = 1;

  constructor(private host: UiHost) {
    this.clock.append(this.hour, this.alarm);
    this.top.append(el('div', 'when', this.sky, this.clock), this.goalE, this.mats, this.saveNotice);
    this.side.append(el('div', 'glass iron-rim', this.map.mini), this.placeE);
    const skills = el('div', 'slots');
    for (let i = 0; i < 6; i++) { const im = img(''), cd = el('div', 'cd'), key = el('div', 'key'), n = el('div', 'n'), e = el('div', 'slot', im, cd, key, n); this.slots.push({ e, im, cd, key, n, id: '' }); skills.append(e); }
    this.flask.append(this.flaskN, el('div', 'key')); skills.append(this.flask);
    this.bars.append(this.blood.canvas, this.lamp.canvas, this.hpT, this.spT, skills, this.ailments.body, this.ailments.feet, this.lv, el('div', 'xpbar', this.xp));
    this.notch.style.left = `${LAMP_MARK * 100}%`;
    this.departure.width = this.departure.height = 15;
    this.inward.width = this.inward.height = 15;
    this.big.append(this.bigName, el('div', 'crest', el('div', 'bar', this.bigLate, this.bigFill, this.cost, this.notch)), this.poise, this.bigNote, this.fire);
    // 建築中は予告や足跡の分だけメニューが伸びる。拾い物と案内はいつもその上に置く。
    const guidance = el('div', 'guidance', this.pickups.root, this.toast, this.hint, this.say);
    this.root.append(this.hurt, this.top, this.side, this.big, this.quarry.label, this.title, this.prompt,
      el('div', 'lower', guidance, this.build), this.bars, this.veil);
  }

  setGame(g: Game | null): void {
    this.quarry.hide(); this.previous = {}; this.outfitIndex = 0;
    this.pickSlot = 'weapon'; this.pickSkill = this.bagPage = 0; this.order = 'new'; this.filters = []; this.weaponKind = '';
    this.walking = undefined; this.departure.remove();
    this.pickItem = null; this.rack = { tab: 'on', page: 0 }; this.recycle.clear();
    this.comparison = undefined;
    this.g = g; this.closePanel(true); this.speech = null; this.building = null; this.toast.replaceChildren(); this.pickups.clear(); this.map.forget(); this.late = 1; this.title.replaceChildren(); this.hintSeconds.clear();
    cls(this.root, 'off', !g);
  }
  get paused(): boolean { return !!this.panel || !!this.building; }
  get open(): boolean { return !!this.panel; }
  /** 会話を送っている間は、触れるキーを会話が受ける。 */
  get talking(): boolean { return !!this.speech; }

  // ───── 毎フレーム

  get reading() { return this.quarry.reading; }
  // 寄せの間は今回の守りを直す。別の夜の道をそこへ混ぜない。
  private get trails() {
    const g = this.g;
    return (g?.horde ? g.horde.record : g?.lastDefense)?.traces;
  }
  get trace() { return this.building?.trail === undefined ? undefined : this.trails?.[this.building.trail]; }

  frame(real: number, screen: (x: number, y: number, z?: number) => { x: number; y: number }, mouse?: { x:number; y:number; foe?:Foe }, angle = CAM_BASE): void {
    const g = this.g; if (!g) return;
    const h = g.hero, st = g.stats, k = this.host.settings.keys, day = g.plan ? g.plan.day - g.day : null;
    const alarm = defenseClock(g);
    text(this.hour, `${g.day} 日目・${hourName(g.time)}`);
    text(this.alarm, alarm);
    cls(this.clock, 'warn', day === 0 && !!alarm);
    this.map.update(g);
    text(this.goalE, goal(g, keyName(k.recall), this.map.way ? '' : this.map.trail.heading(g)));
    const next = this.host.settings.hints && !this.building && !this.map.way && firstRoad(g);
    if (next) {
      if (!this.departure.parentNode) this.goalE.prepend(this.departure);
      const a = walkingArrow(h, next, angle, this.walking);
      if (this.walking !== a) {
        this.walking = a;
        const ctx = this.departure.getContext('2d')!;
        ctx.clearRect(0, 0, 15, 15);
        bearing(ctx, 7, 7, a);
      }
    } else if (this.walking !== undefined) {
      this.walking = undefined;
      this.departure.remove();
    }
    text(this.saveNotice, this.host.temporary ? '記録せずに遊んでいます'
      : this.host.conflict ? '別のタブで記録が変わりました。休止で確認を'
      : this.host.saveFailed ? '記録が止まりました。空き容量と設定の確認を' : '');
    const home = g.zone.id === 'home', m = home ? g.store : g.bag, mt = `${home}${m.wood},${m.stone},${m.iron},${m.dust}`;
    if (this.mats.dataset.k !== mt) { this.mats.dataset.k = mt; this.mats.replaceChildren(el('span', 'small', home ? '蔵' : '荷'), ...(['wood', 'stone', 'iron', 'dust'] as const).map((q) => el('span', 'material', img(miscIcon(q), 'mi'), String(m[q])))); }
    text(this.placeE, g.zone.name);
    const hk = h.hp / st.hp; this.late = hk > this.late ? hk : Math.max(hk, this.late - real * 0.45);
    this.blood.draw(real, hk, this.late, h.ward / st.hp, hk < 0.3 && h.dead <= 0,
      drainLevel(g), (h.drained?.tick ?? 0) > g.tick, g.buffed('stitch') ? g.works.clot/st.hp : 0);
    text(this.hpT, String(Math.max(0, Math.ceil(h.hp))));
    const aim = lampTarget(g);
    this.lamp.mark = aim / st.spirit;
    cls(this.spT, 'enough', !!aim && h.spirit >= aim);
    const sk = h.spirit / st.spirit; this.lampLate = Math.max(sk, this.lampLate - real * 0.6); this.lamp.draw(real, sk, this.lampLate); text(this.spT, String(spiritNumber(h.spirit, aim)));
    const capped = g.level >= LEVEL_CAP;
    width(this.xp, capped ? 1 : g.xp / xpNeed(g.level));
    text(this.lv, String(g.level)); cls(this.lv, 'more', g.points > 0); this.lv.title = capped ? 'レベル上限' : 'レベル'; this.sky.style.setProperty('--t', String(g.time / DAY_LEN));
    cls(this.hurt, 'on', hk < 0.3 && h.dead <= 0);
    const keys = skillKeys(k), open = skillSlots(g.level), tie = needsNeedle(g);
    this.slots.forEach((s, i) => {
      const q = g.skillBar[i], id = q?.id ?? '';
      cls(s.e, 'shut', i >= open);
      cls(s.e, 'marked', !!aim && markedArt(g, id));
      if (s.id !== id) { s.id = id; if (id) s.im.src = skillIcon(id); s.im.hidden = !id; }
      text(s.key, keys[i]);
      const ammo = id === 'hurl' && g.params[i] ? quiver(g, g.params[i]!) : undefined;
      const ready = ammo && ammo.n >= ammo.max;
      const command = g.relics.dead.command(g, id);
      const lit = !!command || id === 'orbit' && g.lit();
      text(s.n, ammo ? `${ammo.n}/${ammo.max}` : command || (lit ? (g.orbs.some(o => o.watch?.ready) ? '移' : '放') : ''));
      cls(s.e, 'on', !!ready || lit || id === 'shroud' && !!g.toggles.shroud);
      if (!q) { cls(s.e, 'tie', false); s.cd.style.height = '0'; cls(s.e, 'no', false); cls(s.e, 'blood', false); return; }
      const P = g.params[i], cd = h.cds[id] ?? 0, full = Math.max(0.4, P?.cd ?? 1);
      s.cd.style.height = lit ? '0' : `${Math.min(100, (cd / full) * 100).toFixed(0)}%`;
      const r = skillReady(g, i); cls(s.e, 'no', r === 'spirit' || r === 'hp' || r === 'weapon');
      cls(s.e, 'blood', !r && !!payment(g, i));
      cls(s.e, 'tie', tie && !r && affects(SKILLS[id], 'stitch'));
    });
    this.ailments.draw(g);
    text(this.flaskN, String(h.flasks)); text(this.flask.lastElementChild as HTMLElement, keyName(k.flask)); cls(this.flask, 'no', h.flasks <= 0);
    cls(this.flask, 'share', h.flasks>0 && canShare(g));
    // 主と大群の棒。
    const b = g.boss, hd = g.horde;
    this.big.hidden = !b && !hd; const bk = hd ? hd.hp / hd.max : b ? b.hp / b.max : 1; this.bigLag = bk > this.bigLag ? bk : Math.max(bk, this.bigLag - real * 0.25); width(this.bigLate, this.bigLag);
    this.notch.hidden = !hd;
    if (!hd) this.cost.hidden = true;
    const leaving = b && !hd && h.dead <= 0 ? returnIn(b) : 0;
    if (!hd) cls(this.bigNote, 'retreat', !!leaving);
    const balance = b && !hd && !leaving && h.dead <= 0 ? bossPoise(b) : null;
    this.poise.hidden = !balance;
    if (balance) {
      const open = balance.state === 'open', steady = balance.state === 'steady';
      cls(this.poise, 'open', open); cls(this.poise, 'steady', steady);
      text(this.poiseName, steady ? `体勢が減らない　あと ${balance.left} 秒` : open ? '追撃の隙' : '体勢');
      width(this.poiseFill, balance.fraction);
    }
    this.fire.hidden = !hd || !g.structs.some(armed);
    if (hd) {
      const guest = hd.lull > 0 && comingCompany(hd);
      text(this.bigName, guest ? `${hordeKind(hd.kind).name}　＋ ${guest.name}` : hordeKind(hd.kind).name);
      cls(this.notch, 'lost', !earnsExtra(hd.hp, hd.max));
      width(this.bigFill, hd.hp / hd.max); cls(this.bigFill, 'lamp', true);
      width(this.coals, hd.fire / FIRE_MAX); cls(this.fire, 'dying', hd.fire < 10);
      const alive = g.foes.reduce((n, f) => n + (f.horde && f.state !== 'dead' ? 1 : 0), 0);
      const left = hd.left.length + hd.coming + alive + (hd.bout === hd.bouts.length - 1 && !hd.led ? 1 : 0);
      const last = !left && hd.lull <= 0 && lastHazard(g);
      const burning = hd.lull <= 0 && hd.last >= LAST_CALL && alive > SCATTERED;
      const snuff = g.tells.some(t => t.snuff === 'primed');
      cls(this.bigNote, 'retreat', burning || snuff);
      this.cost.hidden = !burning;
      if (burning) {
        const fuel = Math.min(hd.hp / hd.max, flareCost(alive));
        width(this.cost, fuel);
        this.cost.style.left = `${((hd.hp / hd.max - fuel) * 100).toFixed(1)}%`;
      }
      const due = flareStart(hd);
      const warning = burning ? (hd.last < due
        ? `あと${Math.ceil(due - hd.last)}秒で灯を消費　${alive}体 → ${SCATTERED}体まで減らせ`
        : `灯を削って焼いている　残り${alive}体`) : '';
      text(this.bigNote, hd.lull > 0 ? `次は${roadsTo(nextRoads(hd))}から　あと ${Math.ceil(hd.lull)} 秒${this.building ? '' : `　${keyName(k.build)} で備える`}`
        : warning || (snuff ? `迷い火　${keyName(k.dodge)} で緑の印へ回避` : '') || `${hd.bout + 1} / ${hd.bouts.length} の寄せ　／　${last || `残る死者 ${left}`}`);
    } else if (b) {
      text(this.bigName, b.name ?? BOSSES[b.boss!]?.title ?? '');
      width(this.bigFill, b.hp / b.max); cls(this.bigFill, 'lamp', false);
      if (leaving) {
        text(this.bigNote, `主の間へ　あと${leaving}秒で主の傷が癒える`);
        if (!this.inward.parentNode) this.bigNote.prepend(this.inward);
        // 地図と違い、カメラの回転や奥行きを含む画面上の向き。
        const at = screen(h.x, h.y), to = screen(b.homeX, b.homeY), ctx = this.inward.getContext('2d')!;
        ctx.clearRect(0, 0, 15, 15);
        bearing(ctx, 7, 7, Math.atan2(to.y - at.y, to.x - at.x));
      } else text(this.bigNote, b.recognized && b.cds.arrived > 0 ? TOKENS[g.zone.id].line : b.cds.arrived > 0 ? BOSSES[b.boss!].line : b.cds.study > 0 || b.cds.shatter > 0 ? weakness(b) : '');
    }
    if (mouse && !b && !hd && !this.building && !this.paused && !this.speech && h.dead <= 0)
      this.quarry.update(g, real, screen, mouse, mouse.foe);
    else this.quarry.hide();
    // 触れる物の案内。
    const n = g.near, at = n?.spot ?? n?.portal ?? n?.struct ?? n?.drop;
    if (at && !this.paused && !this.speech && h.dead <= 0) {
      const label = n!.spot?.kind === 'rest' && g.horde ? '次の寄せを迎える' : n!.spot?.label ?? n!.portal?.label ?? (n!.struct ? (n!.struct.hp <= 0 ? '直す' : n!.struct.kind === 'smithy' ? '鍛冶場を使う' : '薬草台を使う') : n!.drop?.key === 'lost' ? '落とした荷を拾う' : '亡骸の前に立つ');
      const me = screen(h.x, h.y, 58), p = n!.portal ? me : screen(at.x, at.y, 40), t = `${keyName(k.use)}|${label}`;
      if (this.prompt.dataset.k !== t) { this.prompt.dataset.k = t; this.prompt.replaceChildren(el('span', 'kbd', keyName(k.use)), label); }
      if (Math.abs(p.x - me.x) < 130 && p.y > me.y && p.y < me.y + 150) p.y = me.y; // 札で主人公の頭を隠さない
      this.prompt.style.transform = `translate(${Math.round(Math.max(80, Math.min(innerWidth - 80, p.x)))}px,${Math.round(Math.max(40, p.y))}px) translate(-50%,-100%)`; this.prompt.hidden = false;
    } else this.prompt.hidden = true;
    if (this.speech && Math.hypot(this.speech.x - h.x, this.speech.y - h.y) > 110) this.speech = null;
    this.say.hidden = !this.speech;
    darken(g, this.veil);
    this.drain();
    this.guide(real);
    this.buildBar();
  }
  private drain(): void {
    const g = this.g!;
    for (const n of g.notes.splice(0)) {
      if (n.kind === 'place' && n.text === g.zone.name) { this.bigTitle(n.text, WORLD[g.zone.id] ? `レベル ${g.zoneLevel()} ほど` + atDoor(g,keyName(this.host.settings.keys.map)) : ''); continue; }
      const e = el('div', `toast ${n.kind}`, n.text); this.toast.append(e); while (this.toast.children.length > 4) this.toast.firstChild!.remove();
      setTimeout(() => e.remove(), n.kind === 'info' ? 3200 : 6500);
    }
    if (!this.panel && !this.speech) { const a = g.asks.shift(); if (a) this.answer(a); }
  }
  bigTitle(t: string, sub = ''): void { const e = el('div', 'bt', el('div', 'a', t), sub && el('div', 'b', sub)); this.title.replaceChildren(e); setTimeout(() => e.remove(), 3800); }
  /** 遊びの合図のうち、文字で残す物。 */
  on(e: Fx): void {
    const g = this.g!;
    if (e.k === 'takeitem' || e.k === 'carried') {
      // 同じフレームで拾った装備は袋の末尾にまとまっている。
      for (let i = g.items.length - 1; i >= 0; i--) if (g.items[i].id === e.id) {
        this.pickups.item(g, g.items[i], keyName(this.host.settings.keys.bag));
        break;
      }
    }
    if (e.k === 'takemat' && e.text && e.text !== 'lost') this.pickups.material(e.text as Mat, e.n!);
    if (e.k === 'takemat' && e.text === 'lost') this.pickups.notice(null, '落とした荷を取り戻した', 'gold');
    if (e.k === 'revive') {
      const what = [g.lastFall?.dropped && g.lost && '落とした荷', lastDuel(g) && '前の戦い'].filter(Boolean).join('と');
      if (what) this.pickups.notice(null, `装備と経験値は残る　${what}は地図（${keyName(this.host.settings.keys.map)}）へ`, 'small');
    }
    if (e.k === 'takeflask') this.pickups.notice(miscIcon('phial'), '薬を補った', 'small');
    if (e.talent === TALENT_CAP) this.pickups.notice(null, `能力は合計 ${TALENT_CAP}点まで　いつでも振り直せる`, 'gold');
    if (e.k === 'levelup') this.bigTitle(`レベル ${e.n}${e.n === LEVEL_CAP ? '（上限）' : ''}`, this.learned(e.n!) || (e.talent ? '能力を一つ選べる' : '体力と気力が戻った'));
    if (e.k === 'bossstart') this.title.replaceChildren(); // 戦場に現れる合図を隠さない。ひと言は名前の下へ
    if (e.k === 'hordestart') { this.building = null; this.bigTitle(hordeKind(e.text!).name, e.n ? 'また来る。灯を守れ' : '灯を守れ'); }
    if (e.k === 'hordewon') this.bigTitle('夜が明ける', e.talent ? '大群を退けた。能力を一つ多く選べる。' : '大群を退けた。門に戦利品が残っている。');
    if (e.k === 'deny' && e.text === 'spirit') this.flash(this.lamp.canvas);
    if (e.k === 'bossdead') this.bigTitle(BOSSES[e.text!].title, QUIET[e.text!][1]);
  }
  private flash(e: HTMLElement): void { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }
  private learned(n: number): string { const got = Object.values(SKILLS).filter((s) => learnAt(s.id) === n && (!(s.fam in { sword: 1, great: 1, spear: 1, mace: 1, bow: 1, rite: 1 }) || s.fam === this.g!.family())).map((s) => s.name); return got.length ? `使えるようになった技：${got.join('、')}` : skillSlots(n) > skillSlots(n - 1) ? '技の欄が一つ増えた' : ''; }

  /** 初めての間だけ、いま要る操作を一つずつ出す。できたら消える。 */
  private guide(real: number): void {
    const g = this.g!;
    this.comparison = undefined;
    if (!this.host.settings.hints) { this.hint.hidden = true; return; }
    practiced(g);
    if (this.building) taught(g, 'build');
    if (this.paused || this.speech) { this.hint.hidden = true; return; }
    if (this.quarry.readingTraits) taught(g, 'traits');
    const tip = promptFor(g);
    if (!tip) { this.hint.hidden = true; return; }
    const { id, item } = tip;
    if (id === 'detail') { this.comparison = item; taught(g, 'gear'); }
    this.hint.hidden = false;
    text(this.hint, this.lesson(tip));
    const t = (this.hintSeconds.get(id) ?? 0) + Math.min(0.25, real);
    if (t > 7 && id !== 'move' && id !== 'attack') taught(g, id);
    this.hintSeconds.set(id, t);
  }
  private lesson({ id, item }: Prompt): string {
    const k = this.host.settings.keys;
    switch (id) {
      case 'move': return `${keyName(k.up)}${keyName(k.left)}${keyName(k.down)}${keyName(k.right)} で歩く`;
      case 'flask': return `${keyName(k.flask)} で薬を飲む`;
      case 'attack': return 'マウスで狙い、左長押しで三連撃。金の印が二つで次が三打目';
      case 'dodge': return `敵が構えたら ${keyName(k.dodge)} で回避。攻撃の途中でも出せる`;
      case 'shield': return 'マウスで盾を敵に向ける。後退中も正面からのダメージを25％減らす';
      case 'skill': {
        const keys = [this.g!.skillBar[0] && '右ボタン', this.g!.skillBar[1] && keyName(k.s2)].filter(Boolean);
        return keys.join(' または ') + ' で技を出す。通常攻撃を当てると気力が戻る';
      }
      case 'traits': return '頭に印のある敵にマウスを重ねると、特性と対処法が分かる';
      case 'detail': return `「${VIRTUES[item!.virtues[0]].label}」の付いた装備を拾った。${keyName(k.bag)} で今の装備と比べる`;
      case 'gear': return `${keyName(k.bag)} で装備を替える`;
      case 'points': return `${keyName(k.talents)} で能力を選ぶ。いつでも選び直せる`;
      case 'skills': return `${keyName(k.skills)} で技を選ぶ。覚えた技は何度でも入れ替えられる`;
      case 'build': return `${keyName(k.build)} で建てる。鍛冶場で武器を鍛えられる`;
      case 'recall': return `${keyName(k.recall)} を押し、${RECALL_TIME}秒間立ち止まると門へ帰れる`;
      case 'map': return `${keyName(k.map)} で地図を開く。見つけた道に旗を立てられる`;
    }
  }

  // ───── キー

  /** UI が使うキーなら true。 */
  key(code: string): boolean {
    const g = this.g, k = this.host.settings.keys;
    if (this.waitKey) { if (code !== 'Escape') { for (const a of ACTIONS) if (k[a.id] === code) k[a.id] = k[this.waitKey]; k[this.waitKey] = code; saveSettings(this.host.settings); } this.waitKey = null; this.redraw?.(); return true; }
    if (!g && this.panel?.classList.contains('origin') && pickOrigin(this.panel, code)) return true;
    // 開いている画面のボタンはここで押し、キーを遊びの側へ渡さない（閉じた同じ押しで回避が出ないように）。
    if (this.panel && code === k.use && document.activeElement?.matches('select, input')) return true;
    if (this.panel && (code === k.use || code === 'Enter' || code === 'Space')) { const e = document.activeElement; (e instanceof HTMLButtonElement && this.panel.contains(e) ? e : this.panel.querySelector<HTMLButtonElement>('button.main:not(.off)'))?.click(); return true; }
    if (!g) { if (code === 'Escape' && this.panel) { this.back(); return true; } return !!this.panel; }
    if (code === 'Escape') { if (this.panel) this.back(); else if (this.building) this.building = null; else if (this.speech) this.speech = null; else this.menu(); return true; }
    const page = PAGES.find(([, , a]) => a && k[a] === code)?.[0] ?? (code === 'Tab' && !Object.values(k).includes('Tab') ? 'gear' : undefined);
    if (page && g.hero.dead <= 0) { if (this.panel?.classList.contains('book') && this.page === page) this.closePanel(); else if (!this.panel || this.panel.classList.contains('book')) { this.building = null; this.book(page); } return true; }
    if (this.panel) return true;
    if (code === k.build && g.zone.id === 'home' && !pressed(g) && g.hero.dead <= 0) { this.building = this.building ? null : { kind: 'palisade', rot: 0 }; this.speech = null; return true; }
    if (this.building) {
      const n = /^Digit(\d)$/.exec(code), i = n ? (+n[1] + 9) % 10 : -1;
      if (i >= 0 && BUILD_KINDS[i] && buildKey(k, i)) { delete this.building.moving; this.building.kind = BUILD_KINDS[i]; return true; }
      if (code === k.s4) { this.building.rot += Math.PI / 8; return true; }
      if (code === k.s3 && this.hover) {
        if (this.hover.hp > 0) {
          this.building = { ...this.building, kind: this.hover.kind, rot: this.hover.rot, moving: this.hover };
          this.hover = null;
        } else this.host.sound('deny');
        return true;
      }
      if (code === k.s2 && this.hover) { if (!upgrade(g, this.hover)) this.host.sound('deny'); return true; }
      if (code === k.s6) { repairAll(g); return true; }
      return false;
    }
    if (this.speech && code === k.use) { this.nextLine(); return true; }
    return false;
  }
  private back(): void {
    const action = this.panel?.dataset.back;
    if (action === 'map') {
      const top = Number(this.panel?.dataset.legendTop);
      this.book('map');
      const legend = this.panel?.querySelector('.legend');
      if (legend && top) legend.scrollTop = top;
    }
    else if (action === 'study' && this.trial && this.g) {
      this.search(this.g, this.trial.anchor, undefined, undefined, this.trial);
    }
    else if (action === 'notes') this.book('notes', this.panel?.dataset.relic);
    else if (action === 'finds' && this.g) this.finds(this.g, this.reviewAt);
    else if (action === 'estimate') {
      const tops = this.panel?.dataset.savedScroll?.split(',').map(Number) ?? [];
      this.book('gear');
      // 見積もりを閉じた直後の決定キーで、その品を装備してしまわないようにする。
      this.panel?.querySelector<HTMLButtonElement>('.current .estimate')?.focus({ preventScroll: true });
      this.panel?.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = tops[i] ?? 0; });
    }
    else if (action === 'gear' || action === 'skills') this.book(action);
    else if (action === 'rest') this.rest();
    else if (action === 'menu') this.menu();
    else if (action === 'smith') this.smith(this.panel?.dataset.shape);
    else if (!this.panel?.dataset.stay) this.closePanel();
  }

  // ───── 会話と、触れた物への答え

  private nextLine(): void { const s = this.speech!; if (++s.i >= s.lines.length) { this.speech = null; return; } this.showLine(); }
  private showLine(): void { const s = this.speech!; this.say.replaceChildren(el('div', 'who', s.name), el('div', 'tx', s.lines[s.i]), el('div', 'kbd', keyName(this.host.settings.keys.use))); this.host.sound('select'); }
  speak(name: string, lines: readonly string[]): void { const h = this.g!.hero; this.speech = { name, lines, i: 0, x: h.x, y: h.y }; this.showLine(); }
  private answer(a: Ask): void {
    const g = this.g!;
    switch (a.kind) {
      case 'talk': { const t = talk(g, a.id); if (t.choose) this.choice(t); else this.speak(t.name, t.lines); return; }
      case 'trade': this.trade(a.id); return;
      case 'note': if (NOTES[a.id]) this.show('sheet letter', '', b => b.append(inscription(g, a.id))); return;
      case 'rest': this.rest(); return;
      case 'travel': this.travel(a.data === 'coffin'); return;
      case 'remains': this.remains(a); return;
      case 'smith':
        this.map.trail.update(g);
        this.compareFoe = fromStop(g, this.map.trail.stop);
        this.smith(); return;
      case 'herbs': this.herbs(+a.id); return;
      case 'build': repairAll(g); return;
      case 'ending': this.ending(); return;
      default: this.onAsk?.(a);
    }
  }
  /** 時の早送りなど、画面全体を使う答え。 */
  onAsk: ((a: Ask) => void) | null = null;

  private choice(t: Said): void {
    this.show('sheet', t.name, (b) => b.append(...t.lines.map((l) => el('div', 'tx', l)), ...t.choose!.map((c, k) => btn(c.label, () => { this.closePanel(true); const l = choose(this.g!, t, k); if (l.length) this.speak(t.name, l); }, '', !affordable(this.g!, c.give)))));
  }
  private trade(shop: string): void {
    this.show('trade', STALLS[shop]?.name ?? '品物', body => {
      market(this.g!, body, shop, paid => this.host.sound(paid ? 'select' : 'deny'));
    });
  }

  // ───── 開いて使う画面

  private show(kind: string, title: string, draw: (body: HTMLElement) => void, o: { back?: string; stay?: boolean } = {}): void {
    const first = !this.panel;
    if (o.back !== 'study') this.trial = undefined;
    this.waitKey = null; // 操作の画面から別の画面へ移ったら、キーの待ち受けをやめる
    this.panel?.remove();
    const body = el('div', 'body'), p = el('div', `panel iron ${kind}`, title && el('h2', '', title), body);
    if (o.back) p.dataset.back = o.back; if (o.stay) p.dataset.stay = '1';
    if (!o.stay) {
      const back = o.back === 'study' ? '細工の手掛かりに戻る' : o.back === 'estimate' ? '現在の性能に戻す' : o.back === 'rest' ? '灯の前に戻る' : o.back === 'gear' ? '袋に戻る' : o.back === 'finds' ? '拾い物に戻る' : o.back === 'skills' ? '技の欄に戻る' : o.back === 'notes' ? '手記に戻る' : o.back === 'map' ? '地図に戻る' : o.back === 'smith' ? '鍛冶場に戻る' : '閉じる';
      p.append(btn(back + '（Esc）', () => this.back(), 'close'));
    }
    this.redraw = () => { const top = body.scrollTop, tops = [...body.querySelectorAll('.scroll')].map((q) => q.scrollTop); body.replaceChildren(); draw(body); body.scrollTop = top; body.querySelectorAll('.scroll').forEach((q, i) => { q.scrollTop = tops[i] ?? 0; }); };
    draw(body);
    this.panel = p; this.root.append(p); cls(this.root, 'modal', true);
    if (first) this.host.sound('open');
  }
  closePanel(quiet = false): void { this.trial = undefined; this.compareFoe = ''; this.sideBySide = false; this.recycle.clear(); if (!this.panel) return; this.panel.remove(); this.panel = null; this.redraw = null; this.waitKey = null; cls(this.root, 'modal', false); if (!quiet) this.host.sound('close'); }
  private again(): void { this.redraw?.(); }
  refresh(): void { this.again(); }
  private pay(ok: unknown): void { this.host.sound(ok ? 'select' : 'deny'); this.again(); }

  book(page: Page, reopen?: string): void {
    if (this.g && (page === 'map' || page === 'skills' || page === 'talents'))
      taught(this.g, page === 'talents' ? 'points' : page);
    const it = this.comparison;
    if (page !== 'gear') this.sideBySide = false;
    if (page === 'gear' && !this.panel && it && this.g?.items.includes(it)) {
      this.pickSlot = slotFor(this.g.gear, it);
      this.sideBySide = true; this.filters = []; this.weaponKind = ''; this.pickItem = it; this.bagPage = -1;
    }
    this.comparison = undefined;
    this.page = page;
    this.show('book', '', (body) => {
      const g = this.g!, k = this.host.settings.keys;
      const tabs = el('div', 'tabs', ...PAGES.map(([id, name, a]) => btn([name, a ? el('span', 'kbd', keyName(k[a])) : null], () => this.book(id), id === this.page ? 'sel' : '')));
      if (this.page === 'gear' || this.page === 'skills') {
        const linked = artButton(g, () => this.linkedArts(g));
        if (linked) tabs.append(linked);
      }
      if (this.page === 'gear') {
        const n = g.items.filter(it => !it.seen).length;
        if (n) tabs.append(btn(`拾い物　全部位 ${n}`, () => this.finds(g), 'finds gold'));
      }
      body.append(tabs);
      const box = el('div', `page ${this.page}`); body.append(box);
      if (this.page === 'outfits') {
        outfitBook(g,box,this.outfitIndex,skillKeys(k),(index,action) => {
          this.outfitIndex = index;
          if (action === 'wear') {
            this.pickItem = null; this.previous = {}; this.sideBySide = false;
            this.filters = []; this.bagPage = 0; this.weaponKind = '';
          }
          if (action === 'wear' || action === 'record') for (const id of g.reserved) this.recycle.delete(id);
          this.host.sound(action==='fail' ? 'deny' : 'select');
        });
      } else if (this.page === 'gear') this.gearPage(g, box); else if (this.page === 'skills') this.skillPage(g, box); else if (this.page === 'talents') this.talentPage(g, box); else if (this.page === 'map') this.mapPage(g, box); else journal(g, box, id => this.search(g, null, undefined, id), reopen);
    });
    if (page === 'notes' && reopen) {
      // show が画面を差し込んだ後で、開いた一品から読み直せる位置に戻す。
      const active = this.panel?.querySelector<HTMLButtonElement>(`.index button[data-relic="${reopen}"]`);
      active?.closest('.relic-record')?.scrollIntoView({ block: 'nearest' });
      active?.focus({ preventScroll: true });
    }
  }
  private linkedArts(g: Game, selected?: Item): void {
    const back = this.page;
    const focus = selected ?? (back === 'gear' ? g.gear[this.pickSlot] : undefined);
    this.show('book', '装備と技', b => {
      relicArts(g, b, skillKeys(this.host.settings.keys), focus, {
        weapon: family => {
          this.sideBySide = false; this.pickSlot = 'weapon'; this.weaponKind = family;
          this.bagPage = 0; this.pickItem = null; this.filters = [];
          this.book('gear');
        },
        skills: slot => { this.pickSkill = slot; this.book('skills'); },
        changed: slot => { this.pickSkill = slot; this.host.sound('select'); },
      });
    }, { back });
    this.panel?.querySelector('.list .sel')?.scrollIntoView({ block: 'nearest' });
  }
  private finds(g: Game, at?: FindPosition): void {
    this.show('book', '拾い物', b => {
      const box = el('div', 'page two'); b.append(box);
      newFinds(g, box, (it, slot) => {
        this.pickSlot = slot; this.filters = []; this.weaponKind = ''; this.order = 'new';
        this.compareWithWorn(it);
      }, it => {
        this.recycle.delete(it.id); it.lock = true; this.host.sound('select');
      }, () => this.book('gear'), this.recycle, pos => this.scrap(g, undefined, pos), at);
    }, { back: 'gear' });
    if (at) this.panel?.querySelector('.goods .sel')?.scrollIntoView({ block: 'nearest' });
  }
  private compareWeapons(id: string): void {
    this.compareFoe = id; this.pickSlot = 'weapon'; this.order = 'weak';
    this.pickItem = null; this.filters = []; this.weaponKind = ''; this.bagPage = 0;
    this.book('gear');
  }
  private tryTogether(g: Game, plan: PairChoice): void {
    this.trial = plan;
    this.show('book', '二品を試着', body => {
      const box = el('div','page outfits fitting');
      body.append(box);
      tryPair(g,box,plan,skillKeys(this.host.settings.keys),(pick,next)=>{
        const old = g.gear;
        if (!g.equipPair(plan.anchor,pick,next.choose)) { this.host.sound('deny'); return; }
        for (const slot of next.changed) {
          this.previous[slot] = old[slot];
          this.recycle.delete(g.gear[slot]!.id);
        }
        this.pickSlot=next.changed[0];
        this.pickItem=old[this.pickSlot] ?? null;
        this.bagPage=-1; this.filters=[]; this.weaponKind=''; this.sideBySide=false;
        this.host.sound('select');
        this.book('gear');
        // 決定を続けて押した時に、外した品へすぐ着替えない。
        this.panel?.querySelector<HTMLButtonElement>('.worn .niche.sel')?.focus({ preventScroll: true });
        this.panel?.querySelector('.goods .sel')?.scrollIntoView({block:'nearest'});
      });
    }, { back: 'study' });
  }
  private search(g: Game, it: Item | null, focus?: string | Wish, relic?: string, reopen?:PairChoice): void {
    const top = this.panel?.querySelector('.legend')?.scrollTop;
    this.show('book', '細工の手掛かり', b => {
      const box = el('div', 'page two'); b.append(box);
      study(g, box, it, w => {
        g.wish = w;
        this.map.trail.set();
        for (const q of g.items) if (fitsWish(q, w)) this.recycle.delete(q.id);
        this.host.sound('select');
      }, (q, wish) => {
        this.pickSlot = leadSlot(g.gear, q, wish, it);
        this.filters = wish.pair ? [wish.pair, wish.id] : [wish.id]; this.weaponKind = q.kind === 'weapon' ? familyOf(q) : '';
        this.order = 'new'; this.pickItem = q; this.bagPage = -1; this.book('gear');
      }, id => this.compareWeapons(id), plan => this.tryTogether(g,plan), focus, relic, reopen);
    }, { back: it ? 'gear' : relic ? 'notes' : 'map' });
    if (relic && this.panel) this.panel.dataset.relic = relic;
    if (top && this.panel) this.panel.dataset.legendTop = String(top);
    if (reopen) this.panel?.querySelector<HTMLButtonElement>('.fit-pair')?.focus({ preventScroll: true });
    if (reopen || focus || relic || it?.unique) this.panel?.querySelector('.list .opt.sel')?.scrollIntoView({ block: 'nearest' });
  }
  private compareWithWorn(it: Item): void {
    this.sideBySide = true; this.pickItem = it; this.bagPage = -1;
    if (it.kind === 'weapon' && this.weaponKind && this.weaponKind !== familyOf(it)) this.weaponKind = '';
    this.filters = this.filters.filter(id => it.virtues.includes(id));
    this.book('gear');
    this.panel?.querySelector('.goods .sel')?.scrollIntoView({ block: 'nearest' });
  }
  private copies(g: Game, sample: Item): HTMLButtonElement | null {
    const stock = g.items.filter(it => it.kind === sample.kind);
    for (const it of Object.values(g.gear)) if (it?.kind === sample.kind) stock.push(it);
    const { count, patterns } = alternatives(sample, stock);
    if (count < 2) return null;
    const b = btn((sample.unique ? '同名 ' : count > patterns.length ? '似た品 ' : '同型 ') + count + '点', () => {
      this.show('book', '装備の比較', body => {
        const box = el('div', 'page gear paired'); body.append(box);
        compareCopies(g, box, sample, stock, it => this.compareWithWorn(it), it => this.recycle.delete(it.id));
      }, { back: 'gear' });
    }, 'chip gold');
    b.title = patternName(sample) + (count > patterns.length ? 'と同じ型や同じ細工の品を比較する' : 'の細工や性能を比較する');
    return b;
  }
  /** 見本と現物を取り違えないよう、ここでは着替え・分解・支払いの操作を出さない。 */
  private estimatePair(g: Game, now: Item, pick: Item): void {
    const tops = [...this.panel!.querySelectorAll('.scroll')].map(e => e.scrollTop);
    const foe = against(opponents(g), this.compareFoe);
    this.show('book', '鍛えた場合の見積もり', body => {
      const column = (it: Item, vs: Item | null) => el('div', 'cards scroll',
        el('h3', '', vs ? '袋の品' : 'いまの装備'), estimate(g, it),
        itemCard(it, vs, g, { preview: true, keys: skillKeys(this.host.settings.keys), foe }));
      body.append(el('div', 'page two quote', column(now, null), column(pick, now)),
        el('div', 'small', `所持　鉄 ${g.store.iron}　残滓 ${g.store.dust}　　　費用は一品ごと。ここでは装備も材料も変わらない。`));
    }, { back: 'estimate' });
    this.panel!.dataset.savedScroll = tops.join(',');
    this.panel!.querySelector<HTMLButtonElement>('.close')?.focus();
  }
  private gearPage(g: Game, box: HTMLElement): void {
    taught(g, 'gear');
    if (g.items.some(q => q.virtues.length > 0)) taught(g, 'detail');
    const kind = SLOTS.find((s) => s.slot === this.pickSlot)!.kind, now = g.gear[this.pickSlot];
    const cell = (it: Item | undefined, name: string, cls0: string, f: () => void): HTMLButtonElement => { const b = btn(it ? [img(itemArt(it), 'art'), it.taint ? el('i', 'stain') : null] : el('span', 'small', name), f, `niche rank${it?.rank ?? 0}${it ? '' : ' empty'} ${cls0}`); b.title = it ? itemName(it) : name; return b; };
    const jump = (page = 0) => {
      this.pickItem = null; this.bagPage = page;
      this.again();
      this.panel?.querySelectorAll('.goods, .cards').forEach(view => { view.scrollTop = 0; });
    };
    const slot = (s: (typeof SLOTS)[number]): HTMLElement => cell(g.gear[s.slot], s.name, s.slot === this.pickSlot ? 'sel' : '', () => { this.pickSlot = s.slot; this.filters = []; jump(); });
    const by = (q: SlotName): HTMLElement => slot(SLOTS.find((s) => s.slot === q)!);
    const worn = el('div', 'worn', el('div', 'doll', el('div', 'col', by('weapon'), by('hands'), by('ring1'), by('ring2')), portrait(g), el('div', 'col', by('head'), by('body'), by('feet'), by('amulet'))), el('div','scroll equipment-stats',this.keyStats(g), this.statBox(g)));
    const stock = g.items.filter(i => i.kind === kind);
    if (kind === 'weapon' && !stock.some(i => familyOf(i) === this.weaponKind)) this.weaponKind = '';
    const pool = kind === 'weapon' && this.weaponKind ? stock.filter(i => familyOf(i) === this.weaponKind) : stock;
    const { list, filters, counts } = matchingGear(pool, this.filters);
    this.filters = filters;
    const foes = kind === 'weapon' ? opponents(g) : [], lord = against(foes, this.compareFoe);
    const compare = lord && weakness(lord);
    if (this.order === 'weak' && !compare) this.order = 'new';
    list.sort((a, b) => {
      // 弱点順を自分で選んだ時だけ、探す品の印よりも相性を優先する。
      if (this.order === 'weak' && lord) {
        const worth = affinity(lord, basicType(b)) - affinity(lord, basicType(a));
        if (worth) return worth;
      }
      if (g.wish) {
        const sought = Number(fitsWish(b, g.wish)) - Number(fitsWish(a, g.wish));
        if (sought) return sought;
      }
      if (this.order === 'rank') return b.rank - a.rank || b.virtues.length - a.virtues.length || b.level - a.level || b.id - a.id;
      if (this.order === 'lock') return Number(!!b.lock || g.reserved.has(b.id)) - Number(!!a.lock || g.reserved.has(a.id)) || b.id - a.id;
      return b.id - a.id;
    });
    // 長い旅の所持品でも、選択のたびに全ての絵を用意しない。
    const size = 24, pages = Math.ceil(list.length / size);
    if (this.bagPage < 0 && this.pickItem) this.bagPage = Math.floor(list.indexOf(this.pickItem) / size);
    this.bagPage = Math.max(0, Math.min(pages - 1, this.bagPage));
    const visible = list.slice(this.bagPage * size, (this.bagPage + 1) * size);
    if (!this.pickItem || !visible.includes(this.pickItem)) this.pickItem = visible[0] ?? null;
    const pick = this.pickItem;
    const byEffect = document.createElement('select'); byEffect.className = 'by-effect small';
    byEffect.setAttribute('aria-label', '細工で絞り込む');
    byEffect.append(new Option(filters.length ? '条件を消す' : 'すべての細工', ''));
    if (filters.length) byEffect.append(new Option(counts.size ? '細工を追加' : '絞り込み中', '+', true, true));
    const ids = [...counts.keys()].sort((a, b) => VIRTUES[a].label.localeCompare(VIRTUES[b].label, 'ja'));
    for (const id of ids) byEffect.append(new Option(`${VIRTUES[id].label}（${counts.get(id)}）`, id));
    onChoice(byEffect, () => {
      if (byEffect.value === '+') return;
      this.filters = byEffect.value ? [...filters, byEffect.value] : [];
      jump();
    });
    const order = el('div', 'sort', ...([['new', '新着'], ['rank', '等級'], ['lock', '保護'], ['weak', '弱点']] as const).map(([id, word]) =>
      id === 'weak' && !compare ? null : btn(word, () => { this.order = id; jump(); }, this.order === id ? 'chip sel' : 'chip')), byEffect);
    const tags = el('div', 'chips sieve');
    for (const id of filters) {
      const b = btn(VIRTUES[id].label + ' ×', () => { this.filters = filters.filter(f => f !== id); jump(); }, 'chip small engraved');
      b.title = VIRTUES[id].label + 'を条件から外す';
      tags.append(b);
    }
    const have = el('div', 'goods list scroll');
    const toggle = (it: Item) => {
      if (!selectable(it,g.reserved)) return;
      if (this.recycle.has(it.id)) this.recycle.delete(it.id); else this.recycle.add(it.id);
      this.again();
    };
    for (const it of visible) {
      const k = lord ? affinity(lord, basicType(it)) : 0;
      const bonus = k ? el('div', k > 0 ? 'up' : 'down', (k > 0 ? '+' : '−') + Math.round(Math.abs(k) * 100) + '%') : null;
      const marked = this.recycle.has(it.id);
      const badge = g.reserved.has(it.id) ? el('span','engraved','支度') : it.lock ? el('span', 'engraved', '保護') : !it.seen ? el('span', 'gold', '新') : null;
      const b = btn([itemIcon(it), el('span', 'nm', itemLabel(it),
        el('span', it.virtues.length ? 'small engraved' : 'small', details(it))),
        el('span', 'small item-mark',
          fitsWish(it, g.wish) || badge ? el('span', '', fitsWish(it, g.wish) ? '◇' : '', badge) : null,
          marked ? el('span', 'down', '分解') : 'Lv.' + it.level, bonus)],
        () => { this.pickItem = it; it.seen = true; this.again(); this.resetCard(); }, it === pick ? 'sel' : '');
      b.title = [itemName(it), ...(lord && k ? [(lord.name ?? FOES[lord.kind].name) + (k > 0 ? 'の弱点' : 'の耐性')] : []), ...it.virtues.map(id => VIRTUES[id].text), selectable(it,g.reserved) ? '右クリックでまとめて分解に加える' : ''].join('\n');
      b.oncontextmenu = e => { e.preventDefault(); toggle(it); };
      have.append(b);
    }
    if (!list.length) have.append(el('div', 'small', 'この部位の替えはない。'));
    const cards = el('div', 'cards scroll');
    const pair = this.sideBySide && !!pick && !!now;
    // 指を替えたり、二品を並べると列の役割が入れ替わる。候補の位置だけを残す。
    const redrawGear = () => {
      const top = have.scrollTop;
      this.book('gear');
      const list = this.panel?.querySelector('.mid .goods');
      if (list) list.scrollTop = top;
    };
    const swap = (): void => { this.sideBySide = !pair; redrawGear(); };
    if (pick) {
      const actions = el('div', 'acts', btn('装備する', () => { this.recycle.delete(pick.id); this.wear(g, pick); }, 'main'),
        btn(lockLabel(g,pick), () => {
          pick.lock = !pick.lock; pick.seen = true; this.recycle.delete(pick.id);
          // 保護順では印を付けた品が別ページへ移る。次のクリックが別の品に当たらないよう追う。
          this.bagPage = -1; this.again();
          this.panel?.querySelector('.goods .sel')?.scrollIntoView({ block: 'nearest' });
        }));
      if (now && !pair) actions.append(btn('並べて比較', swap, 'gold'));
      cards.append(actions);
      const links = el('div', 'acts');
      cards.append(links);
      if (pick.virtues.length || pick.unique) links.append(btn('相性と入手先', () => this.search(g, pick), 'chip gold'));
      const copies = this.copies(g, pick);
      if (copies) links.append(copies);
      if (selectable(pick,g.reserved)) links.append(btn(this.recycle.has(pick.id) ? '分解から外す' : '分解に加える', () => toggle(pick), 'chip'));
      else if (pick.unique && !pick.lock && !pick.taint && !g.reserved.has(pick.id)) {
        links.append(btn('この固有品を分解…', () => this.scrap(g, pick), 'chip'));
      }
      cards.append(itemCard(pick, now ?? null, g, { keys: skillKeys(this.host.settings.keys), foe: lord }));
    }
    const other = now && (!pick || !samePattern(now, pick)) ? this.copies(g, now) : null;
    const view = pair && (now.level < g.level || pick.level < g.level)
      ? btn('鍛えた場合を比べる', () => this.estimatePair(g, now, pick), 'chip gold estimate')
      : null;
    if (view) view.title = '鍛冶場で今のレベルまで鍛えた時の性能と費用を比べる';
    const current = now ? el('div', pair ? 'cards scroll current' : 'now',
      pair ? el('div', 'acts', el('span', 'compared', 'いまの装備'), btn('全身に戻る', swap, 'gold')) : el('div', 'small', 'いまの装備'),
      view && el('div', 'acts', view),
      now.virtues.length || now.unique || other ? el('div', 'acts',
        now.virtues.length || now.unique ? btn('相性と入手先', () => this.search(g, now), 'chip gold') : null, other)
        : pair ? el('div', 'acts small', '細工なし') : null,
      itemCard(now, null, g, { foe: lord })) : null;
    const weak = g.items.filter(it => plain(it,g.reserved) && it.level <= g.level);
    const viewed = list.filter(i => inspected(i,g.reserved) && !fitsWish(i, g.wish));
    const junk = g.items.filter(it => selectable(it,g.reserved) && this.recycle.has(it.id));
    const finger = this.pickSlot === 'ring1' ? '左' : '右';
    const name = kind === 'ring' ? finger + 'の指輪' : SLOTS.find(s => s.slot === this.pickSlot)!.name;
    const heading = el('div', 'sort', el('h3', '', name + '　' + list.length + '点'));
    if (kind === 'ring') heading.append(btn('もう片方', () => {
      this.pickSlot = this.pickSlot === 'ring1' ? 'ring2' : 'ring1';
      // 空いている指を選ぶと全身表示に戻る。列の位置は変わっても、同じ候補を残す。
      redrawGear();
    }, 'chip gold'));
    if (kind === 'weapon') heading.append(familyMenu(stock, this.weaponKind, id => { this.weaponKind = id; this.filters = []; jump(); }));
    const fresh = list.filter(it => !it.seen);
    if (fresh.length) {
      // その場に留まり、比べている欄の中だけで次へ進む。条件を変えただけでは確認済みにしない。
      const read = btn(`未確認 ${fresh.length}`, () => {
        const it = fresh[0];
        it.seen = true; this.pickItem = it; this.bagPage = -1;
        this.again(); this.resetCard();
        this.panel?.querySelector('.mid .goods .sel')?.scrollIntoView({ block: 'nearest' });
      }, 'chip small gold');
      read.title = 'この欄の未確認の品を一つ開く';
      heading.append(read);
    }
    const foe = chooseFoe(foes, this.compareFoe, id => {
      this.compareFoe = id;
      if (this.order === 'weak') jump(); else this.again();
    });
    const middle = el('div', 'mid', heading, order, foe, filters.length ? tags : null, have, bagPages(this.bagPage, pages, jump));
    if (junk.length) middle.append(el('div', 'acts', btn(`分解を確認　${junk.length}点`, () => this.scrap(g)), btn('解除', () => { this.recycle.clear(); this.again(); })));
    else {
      const mark = (items: readonly Item[]) => { for (const it of items) this.recycle.add(it.id); this.again(); };
      if (weak.length) middle.append(btn(`細工なしの並を選ぶ　全部位 ${weak.length}点`, () => mark(weak), 'chip small'));
      if (viewed.length) middle.append(btn(`確認済みの良品を選ぶ　欄内 ${viewed.length}点`, () => mark(viewed), 'chip small'));
    }
    const prev = this.previous[this.pickSlot];
    if (prev && prev !== pick && g.items.includes(prev)) {
      const back = btn('外した品を比べる', () => this.compareWithWorn(prev), 'chip gold');
      back.title = itemName(prev);
      middle.append(back);
    }
    if (pair && current) {
      box.classList.add('paired');
      box.append(middle, current, cards);
    } else {
      if (current) cards.append(current);
      box.append(worn, middle, cards);
    }
  }
  private resetCard(): void { const card = this.panel?.querySelector('.cards:not(.current)'); if (card) card.scrollTop = 0; }
  private scrap(g: Game, relic?: Item, at?: FindPosition): void {
    this.reviewAt = at;
    const back = () => at && g.items.some(it => !it.seen) ? this.finds(g, at) : this.book('gear');
    this.show('book', '分解の確認', b => {
      const box = el('div', 'page two'); b.append(box);
      // 固有品は選択中の一括分解に混ぜない。戻った時にも元の印を残す。
      const items = relic ? [relic] : g.items.filter(i => selectable(i,g.reserved) && this.recycle.has(i.id));
      checkScrap(g, box, items, it => {
        this.recycle.delete(it.id);
        if (items.length === 1) back();
      }, () => {
        if (relic) {
          if (!relic.lock && !relic.taint && !g.reserved.has(relic.id)) g.salvage(relic);
        } else {
          for (const it of items) if (selectable(it,g.reserved)) g.salvage(it);
          this.recycle.clear();
        }
        this.host.sound('select'); back();
      });
    }, { back: at ? 'finds' : 'gear' });
  }
  private wear(g: Game, it: Item): void {
    const previous = g.gear[this.pickSlot];
    g.equip(it, this.pickSlot);
    this.previous[this.pickSlot] = previous;
    this.pickItem = this.sideBySide ? previous ?? null : null;
    if (this.pickItem) this.bagPage = -1;
    this.host.sound('select'); this.again(); this.resetCard();
    const current = this.panel?.querySelector('.current');
    if (current) current.scrollTop = 0;
    this.panel?.querySelector('.goods .sel')?.scrollIntoView({ block: 'nearest' });
  }
  private keyStats(g: Game): HTMLElement { const s = g.stats, row = (a: string, b: string): HTMLElement => el('div', 'st', el('span', '', a), el('b', '', b)); return el('div', 'tally', row('攻撃力', String(shownValue('wpn', s.wpn))), row('体力', String(Math.round(s.hp))), row('気力', String(Math.round(s.spirit))), row('防御', String(shownValue('armor', s.armor))), row('クリティカル', `${shownValue('crit', s.crit)}%`), row('薬', String(s.flask))); }
  private statBox(g: Game): HTMLElement {
    const s = g.stats, out = el('div', 'stats');
    if (g.flag('laststand')) out.append(lastStandLine(g));
    if (s.dodge > 1) out.append(el('div', 'small', `連続回避 ${s.dodge}回${s.dodge >= LIMITS.dodge ? '（上限）' : ''}`));
    for (const k of ['dmg', 'cut', 'pierce', 'blunt', 'fire', 'holy', 'taint', 'melee', 'shot', 'sword', 'great', 'spear', 'mace', 'bow', 'rite', 'prayer', 'ally', 'far', 'burn', 'bleed', 'rot', 'critDmg', 'speed', 'area', 'dur', 'cdr', 'cost', 'spiritRegen', 'spiritHit', 'resist', 'move', 'leech', 'regen', 'thorns', 'heal', 'poise', 'poiseDmg', 'taken', 'luck'] as StatKey[]) if (Math.abs(s[k]) > 0.05) {
      const cap = LIMITED.find(x => x === k);
      out.append(el('div', 'small', affixText(k, s[k]) + (cap && s[k] >= LIMITS[cap] ? '（上限）' : '')));
    }
    if (g.flag('v.stitch')) out.append(el('div','small gold','縫合　赤い縫い目がほどけるまで'),
      el('div','small','一打で失った体力の48%、最大体力の15%までを糸で示す。浅い傷では相手も時間も変わらない。同じ敵に通常攻撃で縫った後は糸が交わる。技の欄に同じ印が出た一手を直接当てる。'));
    if (hasDrain(g)) out.append(el('div', 'small gold', '体力吸収　赤い石一つで4%'),
      el('div', 'small', '体力の玉の下に、あとどれだけ吸えるかを示す。最大16%。毎秒8%分戻る。直撃で傷を負うと、4秒間は石が満ちない。'));
    return out;
  }
  private skillPage(g: Game, box: HTMLElement): void {
    const foes = opponents(g), foe = against(foes, this.compareFoe);
    const open = skillSlots(g.level), keys = skillKeys(this.host.settings.keys), cur = g.skillBar[this.pickSkill];
    const reset = (): void => {
      this.again();
      const detail = this.panel?.querySelector('.skills .detail');
      if (detail) detail.scrollTop = 0;
    };
    const bar = el('div', 'skillbar');
    g.skillBar.forEach((s, i) => {
      const marked = s && markedArt(g, s.id);
      const name = i >= open ? `レベル ${[1, 1, 2, 4, 8, 14][i]} から` : s ? SKILLS[s.id].name : '空き';
      const row = btn([el('span', 'kbd', keys[i]), s ? img(skillIcon(s.id), 'ic') : el('span', 'cell'), el('span', 'nm', name)],
        () => { this.pickSkill = i; reset(); }, i === this.pickSkill ? 'sel' : '', i >= open);
      if (marked) {
        row.classList.add('marked');
        row.setAttribute('aria-label', `${name}（気力に印） ${keys[i]}`);
      }
      bar.append(row);
    });
    const fams = [g.family(), 'fire', 'prayer', 'taint'] as const, list = el('div', 'scroll list');
    for (const f of fams) {
      list.append(el('h3', '', FAMILY_NAMES[f]));
      for (const s of Object.values(SKILLS).filter(q => q.fam === f)) {
        const facts = knows(g, s.id) ? forecast(g, s.id) : null, on = g.skillBar.findIndex(q => q?.id === s.id);
        list.append(btn([img(skillIcon(s.id), 'ic'), el('span', 'nm',
          el('span', '', s.name, on >= 0 ? el('span', 'kbd', keys[on]) : null),
          el('span', 'small', facts ? skillText(facts) : `レベル ${learnAt(s.id)} で使える`),
          facts ? el('span', 'small gold', skillFacts(g, facts, false, foe)) : null)],
          () => { setSkill(g, this.pickSkill, s.id); this.host.sound('select'); reset(); }, cur?.id === s.id ? 'sel' : '', !facts));
      }
    }
    const side = el('div', 'detail scroll', chooseFoe(foes, this.compareFoe, id => { this.compareFoe = id; reset(); }));
    const acts = el('div', 'acts skill-actions');
    const rail = el('div', 'skill-info', side, acts);
    if (cur) {
      const facts = forecast(g, cur.id), s = facts.s;
      side.append(el('h3', '', s.name), el('div', '', skillText(facts)), el('div', 'gold', skillFacts(g, facts, true, foe)));
      const cost = charge(g, s.id), marked = markedArt(g, s.id);
      if (cost || marked) {
        if (marked) side.append(el('div', 'small gold', `気力${skillPrice(cost)}に印。両側の爪が伸びると一回分。`));
        if (cost) side.append(el('div', 'small', spiritLine(g)));
        const pin = btn(marked ? '印を消す' : '気力に印', () => {
          markArt(g, s.id);
          this.host.sound('select');
          reset();
        }, marked ? 'main' : '');
        pin.title = marked ? '灯の印を消す' : `一回分の気力${skillPrice(cost)}を青い灯に刻む。ほかの技にも使える。`;
        acts.append(pin);
      }
      const note = skillNote(facts);
      if (note) side.append(el('p', 'small', note));
      side.append(el('h3', '', 'この技に働く装備'));
      const shown = new Set<string>();
      for (const it of Object.values(g.gear)) {
        if (!it) continue;
        const u = it.unique ? UNIQUES[it.unique] : null;
        const special = u?.skill === s.id && !shown.has(u.name);
        const effects = it.virtues.filter(id => !shown.has(id) && affects(s, id, g));
        if (!special && !effects.length) continue;
        side.append(itemLabel(it));
        if (special) {
          side.append(el('p', 'small', u.text));
          shown.add(u.name);
        }
        for (const id of effects) {
          side.append(el('p', 'small', el('span', 'engraved', VIRTUES[id].label + '　'), VIRTUES[id].text));
          shown.add(id);
        }
      }
      if (!shown.size) side.append(el('p', 'small', 'この技を変える細工は着けていない。'));
      if (!facts.command && !s.tags.includes('ally') && (facts.expanded || Math.abs((facts.width ?? facts.P.area) - 1) >= 0.005))
        side.append(el('p', 'small', (facts.width ? '当たる幅' : '範囲') + 'は装備の効果がない時を100%としている。'));
      side.append(el('p', 'small', '威力は今の装備と構えでの一撃。敵の鎧や耐性で変わる。'));
      side.append(el('p', 'small', '武器の技の位置は系統ごとに覚える。火・祈り・穢れの技は持ち替えても同じ欄に残る。'));
      acts.append(btn('この技を外す', () => { setSkill(g, this.pickSkill, null); reset(); }));
    } else side.append(el('div', 'small', '技を選ぶと、この欄に入る'));
    box.append(bar, list, rail);
  }
  /** 能力：八つの筋を、上から順に深くなる石の窪みで一望する。詳しいことは右の札に出す。 */
  private talentPage(g: Game, box: HTMLElement): void {
    const card = el('div', 'card'), buttons = new Map<string, HTMLButtonElement>();
    let focus: HTMLButtonElement | undefined, blocked: HTMLButtonElement | undefined;
    const show = (t: Talent): void => {
      if (focus && t.id === this.talentAt) return;
      const n = g.talents[t.id] ?? 0, line = LINES.find(l => l.id === t.line)!;
      const lack = missingPoints(g.talents, t), blocker = dependsOnPoint(g.talents, t);
      focus?.classList.remove('sel');
      blocked?.classList.remove('supports');
      focus = buttons.get(t.id);
      blocked = blocker && buttons.get(blocker.id);
      focus?.classList.add('sel');
      blocked?.classList.add('supports');
      this.talentAt = t.id;
      const how = lack ? `「${line.name}」の上${t.tier}段にあと${lack}点` :
        n >= t.max ? '' : g.points > 0 ? '1点使って身に付ける' :
        pointTotal(g) >= TALENT_CAP ? '他の能力から1点戻すと選べる' : 'レベル上昇か防衛成功で1点得る';
      const back = blocker ? `先に「${blocker.name}」を外す` : n > 0 ? '右クリックで1点戻す' : '';
      card.replaceChildren(
        el('div', 'head', img(talentIcon(t.id), 'mark big'), el('div', '',
          el('div', n ? 'gold' : '', t.name), el('div', 'sub', `${line.name}${t.max > 1 ? `・${n}/${t.max}` : n ? '・取得済み' : ''}`))),
        talentBonus(t, n));
      if (how) card.append(el('div', 'sub', how));
      if (back) card.append(el('div', blocker ? 'small prereq' : 'sub', back));
      card.append(el('div', 'lore', line.desc));
    };
    const grid = el('div', 'lines');
    for (const l of LINES) {
      const points = lineCount(g.talents, l.id);
      const col = el('div', 'line', el('h3', '', l.name, points ? el('b', '', String(points)) : null));
      for (let tier = 0; tier < TIER_NEED.length; tier++) {
        const row = el('div', `tier${points >= TIER_NEED[tier] ? '' : ' far'}`);
        for (const t of TALENT_LIST.filter(q => q.line === l.id && q.tier === tier)) {
          const n = g.talents[t.id] ?? 0, take = canTake(g.talents, t) && g.points > 0;
          const pips = t.max > 1 || n ? el('span', 'pips', ...Array.from({ length: t.max }, (_, i) => el('i', i < n ? 'on' : ''))) : null;
          const b = btn([img(talentIcon(t.id), 'mark'), pips], () => {
            show(t);
            if (!canTake(g.talents, t) || g.points <= 0) return;
            g.talents[t.id] = n + 1; g.points--; g.refresh(); this.host.sound('select'); this.again();
          }, `niche${n ? ' rank2' : ''}${take ? ' take' : ''}${!n && !take ? ' dim' : ''}`);
          b.setAttribute('aria-label', `${t.name}${t.max > 1 ? `（${n}/${t.max}）` : n ? '（取得済み）' : ''}。${t.text}`);
          b.addEventListener('mouseenter', () => show(t));
          b.addEventListener('focus', () => show(t));
          b.addEventListener('contextmenu', e => {
            e.preventDefault();
            show(t);
            if (!canDrop(g.talents, t)) { if (n) this.host.sound('deny'); return; }
            g.talents[t.id]--; g.points++; g.refresh(); this.host.sound('select'); this.again();
          });
          buttons.set(t.id, b);
          row.append(b);
        }
        col.append(row);
      }
      grid.append(col);
    }
    show(TALENT_LIST.find(t => t.id === this.talentAt) ?? TALENT_LIST[0]);
    box.append(grid, el('div', 'side-col', el('div', 'pts', '残り', el('b', g.points ? 'gold' : '', `${g.points}点`),
      el('span', 'small', `獲得 ${pointTotal(g)} / ${TALENT_CAP}点`)),
      el('div', 'small', g.level >= LEVEL_CAP ? `レベル ${g.level}（上限）`
        : `レベル ${g.level}　次まで経験 ${Math.ceil(xpNeed(g.level) - g.xp)}`), card,
      el('div', 'small', pointTotal(g) >= TALENT_CAP
        ? '上限に到達。点を戻せば振り直せる。'
        : 'レベル上昇か大群の撃退で1点。'),
      el('div', 'small', '左で取得、右で戻す。振り直し自由。'),
      el('div', 'acts', btn('すべて外す', () => {
        g.points = pointTotal(g); g.talents = {}; g.refresh(); this.again();
      }))));
  }
  private mapPage(g: Game, box: HTMLElement): void {
    const { sheet, guide } = waymarks(g, this.map);
    const road = directions(g, this.map.trail, stop => { this.map.trail.set(g, stop); this.again(); }, id => this.compareWeapons(id));
    const key = (id: string, t: string): HTMLElement => { const m = document.createElement('canvas'), k = mark(id); m.width = m.height = 11; m.getContext('2d')!.drawImage(k, Math.floor((11 - k.width) / 2), Math.floor((11 - k.height) / 2)); return el('span', 'key', m, t); };
    const seen = Object.keys(WORLD).filter((id) => g.flags[`seen:${id}`]);
    const open = openHunts(g);
    const links = (ids: readonly string[], size = 'gold') =>
      el('div', 'loot-links ' + size, ...ids.map(id => btn(VIRTUES[id].label, () => this.search(g, null, id))));
    const requests = (here: boolean): HTMLElement[] => {
      const rows = open.filter(h => (h.land === g.zone.id) === here);
      if (!rows.length) return [];
      return [
        el('h3', '', key('hunt', here ? '夜の頼まれ事' : 'ほかの土地の頼まれ事')),
        el('div','small', here ? '日暮れから。倒すと二つのうち、どちらかの細工を得る。' : '夜に会える相手と、持っている細工。'),
        ...rows.map(h => el('div','commission',
          el('div', 'quarry-name', here ? key(nightPin(h), h.name) : h.name,
            el('span','small', here ? h.place : WORLD[h.land].name+'・'+h.place)),
          links(h.find, 'small gold'),
          here && g.flags[`met:hunt/${h.id}`] ? el('div','small quarry-clue',h.clue) : null)),
      ];
    };
    const signs: HTMLElement[] = [];
    const parcel = showOrder(g, w => this.search(g,null,w), it => {
      this.pickSlot = slotFor(g.gear,it);
      this.filters = []; this.weaponKind = ''; this.order = 'new';
      this.compareWithWorn(it);
    }, item => this.linkedArts(g,item));
    const part = localPart(g.zone.id);
    if (part) {
      const building = BUILDS[part.kind].name, ready = fitted(g, part.kind);
      signs.push(el('h3', '', ready ? part.name : key('salvage', part.name), el('span', ready ? 'up small' : 'gold small',
        ready ? `　${building}を強化済み` : `　${building}の部材`)),
        ready ? el('div', 'small', '建ててある分にも、これから建てる分にも効く。')
          : el('div', '', part.land === 'city' && g.flags['city/broken'] ? '止めた車の後ろに弔鐘が残っている。' : part.clue),
        el('div', 'small', part.effect));
    }
    const lord = faced(g) ?? lastOpponent(g);
    if (lord && weakness(lord)) signs.push(el('h3', '', lord.name ?? FOES[lord.kind].name), el('div', '', weakness(lord)),
      btn('武器を比べる　' + (lord.name ?? FOES[lord.kind].name), () => this.compareWeapons(g.zone.id === 'home' ? 'last' : 'lord')));
    for (const id of facedLords(g)) signs.push(el('h3', '', '戦利品　' + BOSSES[id].title),
      el('div', 'small', '討つと、次のどれかが付いた逸品を落とす。今の武器で使える品が出やすい。'),
      links(GIFTS[id]));
    const plan = announced(g);
    if (plan) {
      if (g.zone.id !== 'home') signs.push(el('h3', '', defenseClock(g)),
        el('div', 'small', '大群が着いてからも、夜半までは迎え撃てる。戻らなければ施設が傷み、報酬はない。'));
      const q = hordeKind(plan.kind), hd = g.horde;
      const roads = !hd ? plan.roads : hd.lull > 0 ? nextRoads(hd) : hd.roads;
      signs.push(el('h3', '', key('horde', q.name)), el('div', 'gold', `${roadsTo(roads)}から`), el('div', '', q.hint));
      if (g.zone.id === 'home') {
        const first = q.mix[0][0];
        signs.push(el('div', 'acts', btn('武器を比べる　' + FOES[first].name, () => this.compareWeapons(first), 'main')));
      }
      const guest = hd && comingCompany(hd);
      if (guest) signs.push(el('h3', '', `${hd.lull > 0 ? '次の' : ''}増援　${guest.name}`), el('div', 'small', guest.hint));
      if (q.front) signs.push(el('h3', '', key('giant', FOES[q.front.giant].name)), el('div', 'small', looseHint(q.front.giant)));
      signs.push(el('div', 'small', '守り切れば、次のどれかが付いた逸品を得る。'),
        links(spoilsOfRaid(q)),
        el('div', 'small', '灯を6割より多く残せば、逸品がもう一点。'));
    }
    if (g.sighting) {
      const { group } = g.sighting;
      signs.push(el('h3', '', key('spoor', '新しい足跡')), el('div', '', group.sign));
      if (g.company?.rule) signs.push(el('div','small',g.company.rule.clue));
      signs.push(el('div', 'small', '一団の持ち物は、次のどれかが付いた逸品。'),
        links(group.find));
    }
    for (const f of g.foes) if (TROPHY[f.kind] && g.flags[`known:${f.kind}`] && f.state !== 'dead' && !f.horde) {
      signs.push(el('h3', '', FOES[f.kind].name), el('div', 'small', looseHint(f.kind, f.loosed)),
        el('div', 'small', f.loosed ? '部位を壊した。三つの細工が付く見込みが上がった。' : '部位を壊すと、三つの細工が付いた逸品を落としやすい。'),
        links(TROPHY[f.kind], 'small gold'));
    }
    const duel = lastDuel(g);
    const report = duel && btn('前の戦い　' + BOSSES[duel.lord].title, () => {
      const top = this.panel?.querySelector('.legend')?.scrollTop;
      this.show('small report duel', '前の戦い', b => review(b, g, duel, {
        compare: id => this.compareWeapons(id),
        skills: (id, slot) => { this.compareFoe = id; this.pickSkill = slot; this.book('skills'); },
        train: () => this.book('talents'),
      }), { back: 'map' });
      if (top && this.panel) this.panel.dataset.legendTop = String(top);
    }, 'main recur');
    box.append(sheet, el('div', 'scroll legend', el('h3', '', g.zone.name), el('div', '', goal(g, keyName(this.host.settings.keys.recall), this.map.trail.heading(g))), guide, report, baggage(g, key),
      btn(g.wish ? '◇ 探す品　' + sought(g.wish) : '細工の手掛かり', () => this.search(g, null), g.wish ? 'gold' : ''), road,
      el('div', 'legendkeys small', ...([['road', '道'], ['stair', '階段'], ['gate', '門'], ['post', '前哨'], ['chest', '櫃'], ['parcel', '探し物'], ['npc', '人'], ['boss', '主'], ['hunt', '頼まれた相手'], ['lost', '落とした荷'], ['leaf', '未読'], ['seal', '固有品の手掛かり'], ['spot', '触れられる物']] as const).map(([id, t]) => key(id, t))), parcel, ...requests(true), ...signs, ...requests(false), el('h3', '', g.zone.id === 'home' ? '防衛で見つかる細工' : 'この土地で見つけやすい細工'),
      links(giftsOf(g.zone.id).filter(id => !VIRTUES[id].weapon || virtuesFor('weapon', undefined, g.family()).some(v => v.id === id)), 'small'), el('h3', '', '歩いた所'), ...seen.map((id) => el('div', id === g.zone.id ? 'gold' : '', `${WORLD[id].name}${g.flags[`site:${id}`] ? '　主は眠った' : id === 'home' ? '' : `　レベル ${levelFor(WORLD[id], g.level, g.depth)}`}`)), g.zone.id === 'home' ? null : btn('門へ帰る', () => { this.closePanel(); g.startRecall(); }, 'main')));
  }
  private smith(picked = ''): void {
    this.show('smith', '鍛冶場', (body) => {
      const g = this.g!, tabs = [['make', '作る'], ['mend', '鍛え直す'], ['named', '名のある品'], ['bind', '穢れを宿す']] as const;
      body.append(el('div', 'tabs', ...tabs.map(([id, n]) => btn(n, () => {
        if (this.forgeTab === id) return;
        this.forgeTab = id;
        // 鍛え直す一覧の深い位置を、注文画面の説明にそのまま引き継がない。
        body.querySelectorAll('.scroll').forEach(s => { s.scrollTop = 0; });
        this.again();
        body.querySelector('.goods .sel, .order-bases .sel')?.scrollIntoView({ block: 'nearest' });
      }, id === this.forgeTab ? 'sel' : ''))), el('div', 'have', costRow(g.store, g.store)));
      const box = el('div', 'page two'); body.append(box);
      if (this.forgeTab === 'make') {
        const cost = forgeCost(g), base = this.forgeBase, { name, names, fam } = BASES[base];
        box.classList.add('order');
        const choices = el('div', 'order-detail scroll', el('div', 'order-head', el('span','gold', `${name}　レベル ${g.level}　良品`), costRow(cost, g.store)));
        if (fam) {
          choices.append(el('div', 'models', ...names.map((n, make) => btn([
            img(itemArtSmall({ base, level: g.level, make }), 'model'), n,
          ], () => { this.forgeMake = make; this.again(); }, this.forgeMake === make ? 'sel' : ''))),
          el('div', 'method', HANDS[fam][this.forgeMake].hint));
        }
        const menu = orders(base).sort((a, b) => b.aims.length - a.aims.length);
        const {gift, aims} = menu.find(o => o.gift.id === this.forgeGift) ?? menu[0];
        const foes = fam ? opponents(g) : [], foe = against(foes, this.compareFoe);
        const target = chooseFoe(foes, this.compareFoe, id => { this.compareFoe = id; this.again(); }, true);
        // まだ作らない。同じ品での通常攻撃だけを比べ、火の技や祈りまで変わると受け取らせない。
        choices.append(el('div', 'order-match', el('h3', '', '細工を選ぶ'), target),
          el('div', 'models gifts', ...menu.map(o => {
            const type = basicType({ base, virtues: [o.gift.id] });
            const k = foe ? affinity(foe, type) : 0;
            const value = k ? (k > 0 ? '+' : '−') + Math.round(Math.abs(k) * 100) + '%' : '';
            const mark = k ? el('span', k > 0 ? 'up small' : 'down small', value) : null;
            const pick = btn([o.gift.label, mark], () => {
              this.forgeGift = o.gift.id; this.again();
            }, gift === o.gift ? 'sel' : '');
            if (foe) pick.title = o.gift.label + '　通常攻撃　' + WOUND_NAMES[type] + ' ' + (value || '±0%');
            return pick;
          })),
          el('div', 'description', gift.text),
          el('div', 'order-finish', el('h3', '', '仕上げを選んで作る'),
            el('div', 'small', '候補から最大二つ。数値は打つまで分からない。')),
          el('div', 'patterns', ...aims.map(a => {
            const stats = a.keys.filter(key => AFFIXES.some(d => d.key === key && suitable(d, base))).map(affixName);
            return btn(el('span', 'nm', el('span', 'gold', a.name), el('span', 'small bonus', stats.join('・'))), () => {
              const it = forge(g, base, a.id, fam ? this.forgeMake : undefined, gift.id);
              this.finish(it);
            }, '', !afford(g.store, cost));
          })));
        const bases = el('div', 'scroll list', ...Object.entries(BASES).map(([id, b]) => btn([
          el('span', 'cell', img(baseIcon(id), 'art')), el('span', 'nm', b.name),
        ], () => {
          if (this.forgeBase !== id) {
            this.forgeBase = id; this.forgeMake = 0; this.forgeGift = '';
            choices.scrollTop = 0;
          }
          this.again();
        }, id === base ? 'sel' : '')));
        box.append(el('div', 'order-bases', bases,
          el('div', 'small note', 'ここで打てない細工は、野で探せ。')), choices);
      } else if (this.forgeTab === 'mend') {
        const { list, picked: it } = rack(g, this.rack, this.pickItem, item => {
          this.pickItem = item; this.again(); this.resetCard();
          if (!item) this.panel?.querySelector('.goods')?.scrollTo(0, 0);
        });
        this.pickItem = it;
        box.append(list);
        if (it) {
          const card = itemCard(it, replaced(g, it), g, { foe: against(opponents(g), this.compareFoe) }), side = el('div', 'scroll list cards', card);
          if (it.level < g.level) card.querySelector('.head')!.after(improvement(g, it, ok => this.pay(ok)));
          if (!it.unique) side.append(refit(g, it, ok => this.pay(ok)));
          box.append(side);
        }
      } else if (this.forgeTab === 'named') {
        ledger(g, box, picked, id => { picked = id; }, id => {
          this.finish(commission(g, id));
        }, () => this.book('notes'));
      } else {
        const worn = SLOTS.map((s) => g.gear[s.slot]).filter((i): i is Item => !!i);
        if (!this.pickItem || !worn.includes(this.pickItem)) this.pickItem = worn[0] ?? null;
        const it = this.pickItem;
        box.append(el('div', 'scroll list', ...worn.map((i) => btn([itemIcon(i), el('span', 'nm', itemLabel(i), i.taint ? el('span', 'taint', `「${TAINTS[i.taint].name}」`) : null)], () => { this.pickItem = i; this.again(); }, i === it ? 'sel' : ''))),
          stainChoices(g, it, id => {
            if (!it) return;
            if (id) this.pay(bind(g, it, id));
            else { unbind(g, it); this.again(); }
          }));
      }
    });
    this.panel?.querySelector('.goods .sel, .order-bases .sel')?.scrollIntoView({ block: 'nearest' });
  }
  /** 仕上がりを見ている間に次の一つを打てないよう、鍛冶場とは別の画面にする。 */
  private finish(it: Item | null): void {
    if (!it) { this.pay(false); return; }
    const g = this.g!, old = replaced(g, it);
    this.host.sound('select');
    this.show('sheet', '仕上がった品', body => {
      const compare = () => {
        it.seen = true;
        this.pickSlot = slotFor(g.gear, it);
        this.filters = []; this.weaponKind = ''; this.order = 'new';
        this.compareWithWorn(it);
      };
      const lock = () => {
        it.seen = true; it.lock = !it.lock; this.recycle.delete(it.id);
        this.host.sound('select'); this.again();
      };
      body.append(el('div', 'acts', btn(old ? '装備欄で比べる' : '装備欄で選ぶ', compare, 'main'),
        btn(lockLabel(g,it), lock, 'chip')));
      if (old) body.append(el('div', 'small', itemLabel(old), ' と比較'));
      body.append(itemCard(it, old, g, { foe: against(opponents(g), this.compareFoe) }));
    }, { back: 'smith' });
    if (it.unique && this.panel) this.panel.dataset.shape = it.unique;
  }
  private herbs(id: number): void {
    this.show('small', '薬草台', (body) => {
      const g = this.g!, b = g.structs.find((q) => q.id === id); if (!b) return;
      const c = upgradeCost('herbs', b.level);
      body.append(el('div', '', `レベル ${b.level}　薬 ${g.stats.flask} つ・回復量 +${Math.round(g.stats.heal)}%`), b.level < MAX_BUILD_LEVEL ? btn([el('span', 'nm', '台を整える', el('span', 'small', b.level === 3 ? '薬がもう一つ増え、回復量 +10%' : '回復量 +10%')), costRow(c, g.store)], () => this.pay(upgrade(g, b)), 'main', !afford(g.store, c)) : el('div', 'small', 'これ以上は良くならない'));
    });
  }
  private rest(): void {
    this.show('small', '灯の前', (body) => {
      const g = this.g!, due = g.plan?.day === g.day && !g.flags[`horde:${g.day}`], done = !!g.flags[`horde:${g.day}`];
      const plan = announced(g);
      if (plan) {
        const next = hordeKind(plan.kind);
        body.append(el('div', 'gold', `${due ? '今夜' : '明晩'}　${next.name}`), el('div', '', `${roadsTo(plan.roads)}から`), el('div', 'small', next.hint),
          el('div', 'small up', '灯を6割より多く残せば、逸品がもう一点。'),
          el('div', 'small', '罠と射手は守り火を使う。攻撃を当てて補う。連撃や召喚でも、戻るのは初撃だけ。'));
      }
      body.append(btn('日暮れまで休む', () => { this.closePanel(); g.waitTo('dusk'); }, '', g.time >= DAY_LEN * 0.6), btn(['夜明けまで眠る', due ? el('span', 'small', '　今夜は眠れない') : null], () => { this.closePanel(); g.waitTo('dawn'); this.host.save(); }, '', due),
        btn([el('span', 'nm', '灯を高く上げる', el('span', 'small', done ? '今夜の大群は、もう去った' : due ? 'すぐに大群を迎える' : g.plan ? '次の大群を、今夜に呼ぶ' : 'まだ、大群の来る気配はない'))], () => { this.closePanel(); this.host.save(); g.callHorde(); }, '', done || !g.plan));
      const r = g.lastDefense;
      if (r) body.append(btn([el('span', 'nm', '前回の防衛', el('span', 'small', `${r.day}日目　${hordeKind(r.kind).name}`)),
        el('span', r.won ? 'up' : 'down', r.won ? '勝利' : '敗北')], () => this.show('small report', '防衛の記録', b => wardbook(b, r, g,
          !g.horde && g.zone.id === 'home' && g.hero.dead <= 0 ? n => this.followTrail(n) : undefined), { back: 'rest' })));
      const c = repairCost(g); if (Object.keys(c).length) body.append(btn([el('span', 'nm', afford(g.store, c) ? '置いた物をすべて直す' : '資材の足りる分だけ直す'), costRow(c, g.store)], () => { repairAll(g); this.again(); }));
    });
  }
  private travel(first = false): void {
    this.show('small', this.g!.depth ? `門　深い夜 ${this.g!.depth}` : '門', (body) => {
      const g = this.g!, to = posts(g).filter((p) => p !== g.zone.id);
      if (g.zone.id === 'home' && (first || (!to.length && !g.flags['slain:firstkeeper'])))
        body.append(el('div', 'memory first', img(memory(g.origin, true), 'fragment'), el('p', 'pre', ORIGINS[g.origin].coffin)));
      if (g.flags['slain:firstkeeper'] && g.zone.id === 'home') body.append(btn('棺を覗く', () => this.ending(), 'main'));
      if (g.zone.id !== 'home') body.append(btn('聖堂の門へ', () => { this.closePanel(); g.enter('home'); }, 'main'));
      // 前哨が増えても見渡せるように、探す細工に手掛かりがある場所だけもう一段添える。
      const closest = nearestPost(g);
      this.map.trail.update(g);
      const trail = this.map.trail, target = trail.route?.via[0];
      const stops = to.filter(p => WORLD[p]).map(p => ({ p, clues: huntClues(g, p) }));
      stops.sort((a, b) => Number(b.p === closest) - Number(a.p === closest) ||
        Number(b.p === target) - Number(a.p === target) || b.clues.length - a.clues.length);
      for (const { p, clues } of stops) {
        const w = WORLD[p], name = el('span', 'nm', w.name);
        if (g.lost && p === closest) name.append(el('span', 'gold small', p === g.lost.zone
          ? 'ここに荷を落とした' : '荷への道　' + WORLD[g.lost.zone].name));
        if (p === target && trail.stop && trail.route) {
          const onward = trail.route.via.slice(1).map(id => WORLD[id].name);
          name.append(el('span', 'up small', onward.length ? '◇ ここから ' + onward.join(' → ') : '◇ 探す品の行き先'));
        }
        if (clues.length) {
          const met = [...new Set(clues.map(q => BOSSES[q.kind]?.title ?? FOES[q.kind].name))];
          name.append(el('span', 'gold small', '◇ 戦った相手　' + met.join('・')));
        }
        const level = el('span', 'small', `レベル ${levelFor(w, g.level, g.depth)}`);
        body.append(btn([name, level], () => { this.closePanel(); g.enter(p, 'post'); }));
      }
      if (g.zone.id === 'home' && !g.flags['seen:field'] && !g.depth)
        body.append(el('p', '', '灯の手前で東へ曲がる。赤い屋根の前の石畳が、農地へ続く。'));
      if (!to.length) body.append(el('div', 'small', g.zone.id === 'home' ? '土地の前哨に灯をともすと、ここから行けるようになる。' : 'ほかに灯のともった前哨はない。'));
    });
  }
  private remains(a: Ask): void {
    const g = this.g!, boss = a.id !== 'named', drop = g.drops.find((d) => String(d.id) === a.data);
    if (!boss && !drop) return;
    this.show('small remains', '', (body) => {
      const t = boss ? TAINTS[BOSS_TAINT[a.id]] : null, r = boss ? nextRite(g, a.id) : null;
      const gift = !r ? (g.level >= LEVEL_CAP ? '残滓を6つ得て、薬が満ちる' : '経験と残滓を得て、薬が満ちる')
        : r[1] ? `${affixText(r[0], r[1])}（消えない）` : '力はもう増えない。大群には戻らない';
      body.append(el('p', 'pre', boss ? REMAINS[a.id] ?? `${BOSSES[a.id].title}は、もう動かない。` : 'もう動かない。まだ、少し温い。'),
        btn(el('span', 'nm', '土に還す', el('span', 'small up', gift), el('span', 'small down', boss ? 'この者の力は使えない' : '穢れは得られない')), () => { this.closePanel(); if (boss) buryBoss(g, a.id); else settleNamed(g, drop!.id, true); }),
        btn(el('span', 'nm', '穢れを取る', ...(boss ? [el('span', 'small up', `「${t!.name}」：${t!.gain}`), el('span', 'small down', `${t!.loss}。この者は、いつか大群を率いて戻る`)] : [el('span', 'small up', '装備に宿せる穢れを一つ得る'), el('span', 'small down', '体力の半分を失う')])), () => { this.closePanel(); if (boss) bindBoss(g, a.id); else settleNamed(g, drop!.id, false); }),
        el('div', 'small', '閉じれば、後で決められる。'));
    });
  }
  sheet(title: string, body: string): void { this.show('sheet', '', (b) => b.append(el('div', 'parch', el('h3', '', title), el('p', 'pre', body)))); }
  private ending(): void {
    this.show('small remains', '', (b) => b.append(el('p', 'pre', '棺は空いている。\n底に、自分の形の窪みがある。'), btn(el('span', 'nm', '横になる', el('span', 'small', '眠る')), () => { this.closePanel(); this.host.ending('sleep'); }), btn(el('span', 'nm', '蓋を閉める', el('span', 'small', '門の番を続ける')), () => { this.closePanel(); this.host.ending('keep'); })));
  }

  // ───── 建てる

  private followTrail(n: number): void {
    const q = this.trails?.[n];
    if (!q) return;
    if (!this.building) {
      this.closePanel();
      this.speech = null;
      this.building = { kind: firstDefense(q), rot: 0 };
    }
    this.building.trail = n;
    this.buildBar();
    const panel = this.build.querySelector('.trails') ?? this.build;
    this.host.showTrace(q, panel.getBoundingClientRect().top);
  }

  private buildBar(): void {
    const g = this.g!, b = this.building;
    this.build.hidden = !b;
    if (!b) { this.hover = null; this.lastText = ''; return; }
    const k = this.host.settings.keys, h = this.hover, m = b.moving;
    const key = `${g.day}|${g.plan?.kind}|${g.horde?.bout}|${b.trail}|${b.kind}|${Object.values(g.store).join()}|${this.why}|${h?.id}|${h?.level}|${h?.hp}|${m?.id}`;
    if (this.lastText === key) return;
    this.lastText = key;
    const sel = h ? h.kind : b.kind, d = BUILDS[sel];
    const pick = (kind: BuildKind) => { delete b.moving; b.kind = kind; };
    // 素材がなくても、何に効くかと、どこへ部材を探しに行けるかは読める。
    const palette = el('div', 'pal', ...BUILD_KINDS.map((q, i) => {
      const key = buildKey(k, i);
      return btn([img(buildIcon(q, fitted(g, q)), 'mark'), key && el('span', 'kbd', key), el('span', 'small', BUILDS[q].name)],
        () => pick(q), q === b.kind ? 'sel' : afford(g.store, BUILDS[q].cost) ? '' : 'short');
    }));
    const info = el('div', 'inf', el('div', '', el('b', 'gold', m ? `移設　${d.name}　レベル ${m.level}` : d.name), `　${d.desc}`));
    const part = SALVAGE[sel];
    const power = COST[sel as keyof typeof COST];
    const from = fitted(g, sel);
    if (power) info.append(el('div', 'small', `守り火 ${power}　`, part
      ? from ? el('span', 'gold', `${part.name}　${part.effect}`) : `${part.place}で${part.name}を探すと強化できる。`
      : '通常攻撃や技を当てると、すべての仕掛けに火が戻る。'));
    const tip = buildingTip(g,sel);
    if (tip && (!h || d.walls || sel === 'holylamp')) info.append(el('div', 'small', tip));
    if (h || m) {
      const note = fieldNote(g, (h ?? m)!);
      if (note) info.append(el('div', 'small', m ? '元の位置　' + note : note));
    }
    if (h) {
      const can = h.hp > 0 && h.level < MAX_BUILD_LEVEL;
      info.append(el('div', '', `レベル ${h.level}　${Math.min(100, Math.ceil(h.hp / h.max * 100))}％　`,
        can ? `${keyName(k.s2)} 鍛える ` : '', can ? costRow(upgradeCost(h.kind, h.level), g.store) : null,
        h.hp > 0 ? `　${keyName(k.s3)} 移す` : '　壊れている', '　右ボタン 片付ける'));
    } else info.append(el('div', '', m ? '材料不要。耐久とレベルはそのまま。' : costRow(d.cost, g.store),
      this.why ? el('span', 'down', `　${this.why}`) : null));
    const look = [k.up, k.left, k.down, k.right].map(keyName).join('');
    info.append(el('div', 'small keys', ...[m ? '左ボタンで移す　右で取消' : '左ボタンで置く',
      `${look} で見回す`, `${keyName(k.s4)}・ホイールで回す`, `${keyName(k.s6)} ですべて直す`, `${keyName(k.build)} で終える`].map(t => el('span', '', t))));
    const plan = g.plan;
    const next = plan && plan.day - g.day <= 1 ? hordeKind(plan.kind) : null;
    const roads = g.horde?.lull ? nextRoads(g.horde) : plan?.roads ?? [];
    const guest = g.horde && comingCompany(g.horde);
    const sign = next && el('div', 'forecast small', el('b', 'gold', `${next.name}　${roadsTo(roads)}　`), next.hint,
      guest && el('div', '', el('b', 'gold', `増援　${guest.name}　`), guest.hint));
    this.build.replaceChildren(el('div', 'build-frame', sign, palette, info));
    const paths = this.trails;
    if (paths?.length) {
      const tab = el('div', 'trails small'), q = this.trace;
      const time = g.horde ? '直前' : '前回';
      if (q && b.trail !== undefined) {
        const n = b.trail;
        const end = q.arrow ? '赤線は矢　盾印で止まる' : !q.shot ? '初撃までの足取り' : q.kind === 'kite' ? '石を放った所' :
          q.kind === 'bloated' ? '胆汁を吐いた所' : '撃った所まで';
        tab.append(el('b', 'gold', `${time}　${n + 1}/${paths.length}　${FOES[q.kind].name}`),
          el('span', '', `${q.bout + 1}度目の寄せ　灯の被害 ${Math.max(1, Math.round(q.damage))}`),
          el('span', 'down', end));
        if (paths.length > 1) tab.append(btn('次の敵', () => this.followTrail((n + 1) % paths.length)));
        tab.append(btn('隠す', () => { delete b.trail; }));
      } else tab.append(btn(`${time}の襲撃を辿る`, () => this.followTrail(0)));
      this.build.append(tab);
    }
  }

  // ───── 休止と設定

  refreshPause(): void { if (this.panel?.classList.contains('pause')) this.again(); }
  menu(): void {
    let failed = false;
    this.show('small pause', '休止', (b) => {
      const g = this.g!;
      b.append(btn('続ける', () => this.closePanel(), 'main'), btn('設定', () => this.settings('menu')), btn('操作', () => this.keys('menu')),
        btn([el('span', 'nm', `難しさ：${HARDNESS[g.hard].name}`, el('span', 'small', HARDNESS[g.hard].desc))], () => { g.hard = (g.hard + 1) % HARDNESS.length; this.again(); }));
      const leave = () => { this.closePanel(); this.host.quit(); };
      if (this.host.temporary) { b.append(btn('記録せずに題へ戻る', leave)); return; }
      if (this.host.conflict) {
        b.append(el('div', 'small down pre', '別のタブで記録が変わりました。\n自動記録を止めています。'));
        const at = this.host.backupSlot;
        if (!canSave(g)) b.append(el('div', 'small', '戦いの最中や、倒れている間は記録できません。'));
        else if (at < 0) b.append(el('div', 'small', '空き枠がありません。この旅は記録できません。'));
        else {
          if (failed) b.append(el('div', 'small down', '書き込めません。空き容量と設定の確認を。'));
          b.append(btn(`空き枠 ${at + 1} に記録して続ける`, () => {
            if (this.host.saveElsewhere(at)) this.closePanel();
            else { failed = true; this.again(); }
          }));
        }
      } else if (!canSave(g)) {
        b.append(btn(['題へ戻る', el('span', 'small down', '　戦いの間と倒れている間は記録できない。直前の記録から続く')], leave));
        return;
      } else {
        if (this.host.saveFailed) b.append(el('p', 'small down', '記録できませんでした。ブラウザの空き容量と設定を確認し、もう一度お試しください。'));
        b.append(btn('記録して題へ戻る', () => {
          if (this.host.save()) leave(); else this.again();
        }));
      }
      if (this.host.saveFailed) {
        const skip = btn('記録せずに題へ戻る', () => {
          if (skip.dataset.sure) { leave(); return; }
          skip.dataset.sure = '1';
          skip.textContent = 'もう一度押すと、記録していない分を失います';
        }, 'small down');
        b.append(skip);
      }
    });
  }
  settings(back = ''): void {
    const s = this.host.settings, set = (): void => { saveSettings(s); this.host.applySettings(); this.again(); };
    this.show('small', '設定', (b) => {
      const vol = (name: string, k: 'vol' | 'music'): HTMLElement => { const i = document.createElement('input'); i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.05'; i.value = String(s[k]); i.oninput = () => { s[k] = +i.value; saveSettings(s); this.host.applySettings(); }; return el('label', 'opt', el('span', 'nm', name), i); };
      const flip = (name: string, k: 'shake' | 'calm' | 'digits' | 'tells' | 'aimAtBody' | 'hints' | 'report', desc = ''): HTMLElement => btn([el('span', 'nm', name, desc && el('span', 'small', desc)), el('span', s[k] ? 'gold' : 'small', s[k] ? '入' : '切')], () => { s[k] = !s[k]; set(); });
      b.append(vol('音の大きさ', 'vol'), vol('音楽の大きさ', 'music'), flip('画面の揺れ', 'shake'), flip('光の点滅を抑える', 'calm'), flip('ダメージの数字', 'digits', '密集時は狙った敵と強敵を優先'), flip('すべての攻撃に印を出す', 'tells', '構えだけの攻撃も地面に示す'), flip('敵の高さに合わせて撃つ', 'aimAtBody', '体や光る継ぎ目で照準に青い印'), flip('操作の案内', 'hints'),
        btn([el('span', 'nm', '描画の細かさ'), el('span', 'gold', { auto: '自動', high: '細かい', low: '軽い' }[s.quality])], () => { s.quality = s.quality === 'auto' ? 'high' : s.quality === 'high' ? 'low' : 'auto'; set(); }), btn('操作のキーを替える', () => this.keys(back)), this.reportRow ? flip('動作の記録を送る', 'report', '処理の重さや動作状況、画面・GPUの情報を開発者に送る') : '');
    }, back ? { back } : {});
  }
  reportRow = false;
  keys(back = ''): void {
    const s = this.host.settings;
    this.show('keys', '操作', (b) => b.append(
      el('div', 'small', 'マウスで狙う　左長押しで三連撃　右で技 1', el('br'), this.host.settings.aimAtBody ? '青い印で体や光る継ぎ目を狙える。' : '射撃は足元を狙う。', el('br'), '金の印が二つ出ると、次が三打目。'),
      el('div', 'keygrid scroll', ...ACTIONS.map((a) => btn([el('span', 'nm', a.name), el('span', 'kbd', this.waitKey === a.id ? '……' : keyName(s.keys[a.id]))], () => { this.waitKey = a.id; this.again(); }))), btn('初めに戻す', () => { this.waitKey = null; resetKeys(s); saveSettings(s); this.again(); })), back ? { back } : {});
  }
  /** 題の画面など、外から組み立てる画面。 */
  custom(kind: string, title: string, draw: (b: HTMLElement) => void, o: { back?: string; stay?: boolean } = {}): void { this.show(kind, title, draw, o); }
}
