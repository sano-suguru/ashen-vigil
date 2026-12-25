// 装備に宿る特別な効果。数値でなく、いつ・どこで・誰に効かせるかが変わる物だけを置く（設計書「ビルド」）。
// 三打目・回避・被弾・撃破など、プレイヤーが起こす出来事に結び付ける。立っているだけで敵が溶ける効果は作らない。
import type { Game } from './game';
import type { Foe, Hit, Item, ItemKind, StatKey, Wound } from './types';
import type { Rng } from '../core/rng';
import type { Params, Skill } from './skills';
import { arc, circle, strike } from './combat';
import { hypot } from '../core/math';

export interface Virtue {
  id: string;
  /** 名の頭に付く持ち主・土地・役目。同じ効果なら同じ頭になるので、落ちた時に名だけで分かる。 */
  owner: string;
  text: string;
  kinds: readonly ItemKind[];
  /** 鍛冶で狙う時の束（craft.ts の AIMS）。 */
  aims: readonly string[];
  /** この効果を好む組み立てが伸ばしている能力。自動プレイと色分けの物差しに使う。 */
  like: StatKey;
}
const V = (id: string, owner: string, kinds: readonly ItemKind[], aims: readonly string[], like: StatKey, text: string): Virtue => ({ id, owner, text, kinds, aims, like });
const LIST: readonly Virtue[] = [
  // ── 武器
  V('flame', '火付け役の', ['weapon'], ['fire'], 'fire', '武器の攻撃と技が火のダメージになり、敵を燃やす。'),
  V('hallow', '聖堂騎士の', ['weapon'], ['holy'], 'holy', '武器の攻撃と技が聖のダメージになり、体勢の崩れた敵に印を刻む。'),
  V('blight', '疫病村の', ['weapon'], ['taint'], 'taint', '武器の攻撃と技が穢れのダメージになり、敵を腐らせる。'),
  V('rift', '石切り場の', ['weapon'], ['steel', 'wall'], 'blunt', '通常攻撃の三打目で、前へ地割れが走る。'),
  V('second', '二度死んだ兵の', ['weapon'], ['steel', 'edge'], 'melee', '通常攻撃の三打目を、少し遅れて影がなぞる。'),
  V('butcher', '屠殺人の', ['weapon'], ['edge'], 'bleed', '通常攻撃で血を流させ、三打目でその血を弾けさせる。流した血が多いほど強い。'),
  V('gale', '風見塔の', ['weapon'], ['edge', 'breath'], 'cut', '通常攻撃の三打目で、刃の形の風が敵を貫いて飛ぶ。'),
  // ── 手
  V('shards', '骨拾いの', ['hands'], ['steel'], 'poiseDmg', '体勢の崩れた敵を打つと、骨の破片が後ろの敵へ飛び散る。'),
  V('piledriver', '杭打ちの', ['hands'], ['steel', 'breath'], 'melee', '技を使った後の通常攻撃が、地を割る重い一打になる。'),
  V('duel', '決闘人の', ['hands', 'head'], ['edge'], 'crit', '敵の一打を引き付けて回避すると、次の一打が必ずクリティカルになり、敵を突き飛ばす。'),
  V('knives', '曲芸師の', ['hands'], ['edge', 'hands'], 'shot', '通常攻撃の三打目に合わせて、離れた敵へ短剣を三本投げる。'),
  V('gatewall', '城門守りの', ['hands', 'body'], ['wall', 'steel'], 'armor', '前から打たれると、盾の形の衝撃で押し返す。4秒に一度。'),
  // ── 足
  V('stubble', '野焼きの', ['feet'], ['fire'], 'fire', '回避した跡に火が残る。'),
  V('landing', '石運びの', ['feet'], ['steel', 'wall'], 'poiseDmg', '回避の終わりに地を踏み鳴らし、まわりの体勢を崩す。'),
  V('caltrops', '脱走兵の', ['feet'], ['hands', 'edge'], 'far', '回避を始めた所に鉄菱を撒く。踏んだ敵は足を取られ、血を流す。'),
  V('sentry', '歩哨の', ['feet'], ['breath', 'holy'], 'area', '1秒動かずにいると足場が固まり、次の技が二度出る。5秒に一度。'),
  // ── 体
  V('furnace', '炉守りの', ['body'], ['fire', 'wall'], 'fire', '大きなダメージを受けると、まわりへ火が噴き出す。5秒に一度。'),
  V('window', '硝子職人の', ['body'], ['wall', 'holy'], 'hp', '体力が半分を切ると、色硝子の護りが体を包む。20秒に一度。'),
  V('spines', '串刺し人の', ['body'], ['wall', 'steel'], 'thorns', '四度打たれるごとに、体から骨の棘が四方へ飛ぶ。'),
  V('pawned', '血を質に入れた者の', ['body'], ['taint', 'breath'], 'hp', '気力が足りない時は、体力を払って技を使える。払った技は強くなる。体力が四割を切る分は払えない。'),
  // ── 頭
  V('stray', '迷い子の', ['head', 'ring'], ['holy', 'hands'], 'holy', '倒した敵の魂が、近くの別の敵へ飛んでいく。'),
  V('belfry', '鐘楼の', ['head'], ['holy', 'breath'], 'spirit', '気力が満ちた時に技を使うと、頭上の鐘が鳴り、まわりの体勢を崩す。'),
  V('bounty', '賞金稼ぎの', ['head', 'amulet'], ['edge', 'breath'], 'dmg', '強い敵や遠くの敵に印が付く。その敵を倒すと、技のクールダウンがすべて終わる。'),
  // ── 指輪
  V('ossuary', '納骨堂の', ['ring'], ['steel', 'taint'], 'blunt', '自分の手で倒した敵の骨が弾け、まわりを打つ。'),
  V('pyre', '火葬人の', ['ring'], ['fire'], 'burn', '燃えている敵を倒すと、その場に炎が残る。'),
  V('tally', '数え役の', ['ring', 'amulet'], ['breath'], 'cdr', '敵を六体倒すごとに、次の技が気力を使わず、強くなる。'),
  V('bloom', '沼守りの', ['ring'], ['taint'], 'rot', '腐っている敵を倒すと、骸から根が伸びて、まわりの敵の足を縛る。'),
  // ── 首飾り
  V('quack', '薬売りの', ['amulet'], ['wall', 'hands'], 'heal', '薬を飲むと煙が広がり、まわりの敵を押し返す。'),
  V('nightwatch', '夜回りの', ['amulet'], ['holy'], 'holy', '薬を飲んで8秒の間、通常攻撃のたびに灯が飛ぶ。'),
  V('rearguard', '殿を務めた者の', ['amulet', 'head'], ['breath', 'wall'], 'spiritRegen', '四体以上の敵に囲まれている間、足元に角灯が据わり、気力の戻りが三倍になる。'),
  V('miniature', '細工師の', ['amulet', 'ring'], ['edge', 'steel'], 'dmg', '技の範囲が四割狭まり、技のダメージが四割増す。'),
];
export const VIRTUES: Record<string, Virtue> = Object.fromEntries(LIST.map((v) => [v.id, v]));
export const VIRTUE_IDS: readonly string[] = LIST.map((v) => v.id);
/** 印：手に入れたことのある効果は、鍛冶で狙って付けられる。 */
export const knownKey = (id: string): string => `virtue:${id}`;
export const virtuesFor = (kind: ItemKind, aim?: string): readonly Virtue[] => LIST.filter((v) => v.kinds.includes(kind) && (!aim || v.aims.includes(aim)));
export function rollVirtue(rng: Rng, kind: ItemKind, gifts?: readonly string[]): string {
  const pool = virtuesFor(kind), own = gifts ? pool.filter((v) => gifts.includes(v.id)) : [];
  return rng.pick(own.length && rng.chance(0.7) ? own : pool).id;
}
export const setVirtue = (it: Item, id: string): void => { it.virtue = id; };

/** 主ごとの落とす傾向。その主の戦い方にちなむ効果が付きやすい。 */
export const GIFTS: Record<string, readonly string[]> = {
  headsman: ['butcher', 'second', 'duel', 'pawned'], warden: ['gatewall', 'landing', 'rift', 'window'], swordheap: ['knives', 'spines', 'second', 'gale'], rider: ['flame', 'stubble', 'pyre', 'furnace'],
  toller: ['belfry', 'landing', 'sentry', 'nightwatch'], plague: ['blight', 'quack', 'bloom', 'caltrops'], undertow: ['blight', 'bloom', 'stray', 'rearguard'], root: ['bloom', 'caltrops', 'blight', 'pawned'], lampkeeper: ['stray', 'nightwatch', 'hallow', 'rearguard'],
  quarry: ['rift', 'landing', 'piledriver', 'miniature'], bones: ['ossuary', 'shards', 'spines', 'rift'], stargazer: ['gale', 'bounty', 'sentry', 'miniature'], manor: ['butcher', 'bounty', 'duel', 'stray'],
  reliquary: ['ossuary', 'hallow', 'shards', 'window'], bishop: ['hallow', 'belfry', 'nightwatch', 'pyre'], firstkeeper: ['gatewall', 'rearguard', 'hallow', 'window'],
  turnkey: ['spines', 'gatewall', 'piledriver', 'tally'], undersong: ['belfry', 'stray', 'sentry', 'tally'], ferryman: ['tally', 'knives', 'pawned', 'bounty'], broodmother: ['bloom', 'blight', 'ossuary', 'spines'],
  foreman: ['rift', 'piledriver', 'landing', 'furnace'], fallenstar: ['hallow', 'gale', 'furnace', 'sentry'], nurse: ['nightwatch', 'quack', 'pyre', 'window'], nameless: ['second', 'duel', 'miniature', 'tally'],
  ropewife: ['caltrops', 'bounty', 'pawned', 'bloom'], swordchild: ['second', 'knives', 'duel', 'tally'], pierman: ['landing', 'gatewall', 'rift', 'quack'], wickman: ['flame', 'pyre', 'stubble', 'furnace'], heartward: ['stray', 'window', 'pawned', 'rearguard'],
};

const on = (g: Game, id: string): boolean => g.flag(`v.${id}`) > 0;
/** 間を空けて起きる効果。使えたら次までの秒を置く。 */
const ready = (g: Game, id: string, wait: number): boolean => { const c = g.hero.cds, k = `v.${id}`; if ((c[k] ?? 0) > 0) return false; c[k] = wait; return true; };
const might = (g: Game, t: Wound): number => g.power(t, t === 'fire' ? 'fire' : t === 'taint' ? 'taint' : t === 'holy' ? 'prayer' : g.family(), ['area']);
/** 武器の力の種類（移していなければ空）。 */
export const temperOf = (g: Game): '' | 'fire' | 'holy' | 'taint' => (on(g, 'flame') ? 'fire' : on(g, 'hallow') ? 'holy' : on(g, 'blight') ? 'taint' : '');

/** 技の値の書き換え。 */
export function virtueParams(g: Game, P: Params, s: Skill, weapon: boolean): void {
  const t = weapon ? temperOf(g) : '';
  if (t) { P.type = t; if (t === 'fire') P.burn += 0.25; if (t === 'taint') P.rot += 0.1; }
  if (on(g, 'miniature')) { P.area *= 0.6; P.dmg *= 1.4; }
  void s;
}
/** 通常攻撃の一打の中身に足す。 */
export function virtueHit(g: Game, h: Hit, last: boolean): void {
  const w = g.stats.wpn, buffs = g.hero.buffs, t = temperOf(g);
  if (t) { h.type = t; if (t === 'fire') h.burn = (h.burn ?? 0) + w * 0.16; if (t === 'taint') h.rot = (h.rot ?? 0) + w * 0.07; }
  if (on(g, 'butcher')) { if (last) h.reap = true; else h.bleed = (h.bleed ?? 0) + w * 0.16; }
  if (buffs.pile > 0) { h.dmg *= 1.8; h.poise = (h.poise ?? 0) * 2.5 + 30; h.push = (h.push ?? 0) + 120; h.stop = (h.stop ?? 0) + 2; }
}
/** 通常攻撃を振った時。again は同じ一打をもう一度出す。 */
export function virtueSwing(g: Game, last: boolean, dir: number, base: number, reach: number, again: () => void): void {
  const h = g.hero, c = Math.cos(dir), n = Math.sin(dir), at = Math.min(60, reach * 0.8);
  if (h.buffs.pile > 0) { h.buffs.pile = 0; g.fx({ k: 'slam', art: 'stake', x: h.x + c * at, y: h.y + n * at, a: dir, r: 34, type: 'blunt' }); }
  if (h.buffs.watch > 0) g.shoot({ team: 'hero', x: h.x + c * 12, y: h.y + n * 12, z: 14, vx: c * 330, vy: n * 330, r: 9, hit: { dmg: might(g, 'holy') * 0.55, type: 'holy', far: true, push: 40, poise: 8 }, life: 0.8, pierce: 0, chain: 0, ret: false, look: 'mote', home: 5 });
  if (!last) return;
  if (on(g, 'rift')) { const seen = new Set<number>(), x0 = h.x, y0 = h.y, d = might(g, 'blunt') * 0.9; for (let q = 0; q < 5; q++) g.after(0.05 + q * 0.055, () => { const x = x0 + c * (34 + q * 25), y = y0 + n * (34 + q * 25); if (g.zone.blocksShot(x, y)) return; strike(g, circle(x, y, 21), { dmg: d, type: 'blunt', far: true, push: 90, poise: 26, stop: 3 }, { seen, from: { x: x0, y: y0 } }); g.fx({ k: 'thud', art: 'hewn', x, y, a: dir, r: 24, type: 'blunt' }); }); }
  if (on(g, 'second')) { g.after(0.2, () => g.fx({ k: 'crowd', art: 'again', x: g.hero.x, y: g.hero.y, a: dir, r: 30 })); g.after(0.3, again); }
  if (on(g, 'gale')) g.shoot({ team: 'hero', x: h.x + c * 20, y: h.y + n * 20, z: 13, vx: c * 400, vy: n * 400, r: 17, hit: { dmg: base * 0.5, type: temperOf(g) || 'cut', far: true, push: 70, poise: 10, stop: 2 }, life: 0.62, pierce: 5, chain: 0, ret: false, look: 'gale', home: 0 });
  if (on(g, 'knives')) {
    const far = g.foesNear(h.x, h.y, 250).filter((f) => f.state !== 'dead' && !f.hidden && f.state !== 'sleep' && hypot(f.x - h.x, f.y - h.y) > 62 && g.zone.sees(h.x, h.y, f.x, f.y)).sort((a, b) => hypot(a.x - h.x, a.y - h.y) - hypot(b.x - h.x, b.y - h.y)).slice(0, 3);
    for (let i = 0; i < 3 && far.length; i++) { const f = far[i % far.length], d = Math.atan2(f.y - h.y, f.x - h.x) + (i >= far.length ? 0.12 * i : 0); g.after(i * 0.05, () => { g.shoot({ team: 'hero', x: h.x, y: h.y, z: 15, vx: Math.cos(d) * 520, vy: Math.sin(d) * 520, r: 6, hit: { dmg: might(g, 'pierce') * 0.6, type: 'pierce', far: true, push: 30, poise: 10 }, life: 0.55, pierce: 0, chain: 0, ret: false, look: 'knife', home: 0 }); }); }
  }
}
export function virtueDodge(g: Game, dir: number, len: number): void {
  const h = g.hero, x0 = h.x, y0 = h.y, w = g.stats.wpn;
  if (on(g, 'stubble')) for (let q = 0; q < 3; q++) g.after(0.02 + q * len * 0.36, () => { if (h.dead <= 0) g.patch('fire', h.x, h.y, 20, 2.6, { dmg: might(g, 'fire') * 0.22, type: 'fire', far: true, burn: w * 0.14, poise: 2 }, 0.45); });
  if (on(g, 'caltrops')) g.patch('caltrops', x0, y0, 30, 6, { dmg: might(g, 'pierce') * 0.16, type: 'pierce', far: true, slow: 1.1, bleed: w * 0.1, ground: true }, 0.6);
  if (on(g, 'landing')) g.after(len, () => { if (h.dead > 0) return; strike(g, circle(h.x, h.y, 50), { dmg: might(g, 'blunt') * 0.45, type: 'blunt', far: true, push: 90, poise: 42, stop: 3 }, { from: h }); g.fx({ k: 'stomp', art: 'burden', x: h.x, y: h.y, a: dir, r: 50, type: 'blunt' }); });
}
/** 引き付けて回避した時。 */
export function virtueDodged(g: Game): void { if (on(g, 'duel')) { g.buff('duel', 3); g.fx({ k: 'chargeup', art: 'gauntlet', x: g.hero.x, y: g.hero.y, a: g.hero.aim }); } }
/** 決闘人：回避の後の一打を、必ずクリティカルにする。 */
export function duelHit(g: Game, h: Hit, f: Foe): boolean {
  if (h.far || !(g.hero.buffs.duel > 0)) return false;
  g.hero.buffs.duel = 0; h.push = (h.push ?? 0) + 260; g.fx({ k: 'execute', art: 'riposteLine', x: g.hero.x, y: g.hero.y, a: Math.atan2(f.y - g.hero.y, f.x - g.hero.x), r: 46 });
  return true;
}
export function virtueOnHit(g: Game, f: Foe, h: Hit): void {
  if (h.reap && f.bleed > 0) { const d = f.bleed * 5; f.bleed = 0; f.bleedT = 0; const { x, y } = f; g.after(0.05, () => { strike(g, circle(x, y, 44), { dmg: d, type: 'cut', far: true, push: 60, poise: 14 }, { los: false }); g.fx({ k: 'gore', art: 'cleaver', x, y, r: 42, type: 'cut' }); }); }
  if (h.far || f.state !== 'stagger') return;
  if (on(g, 'hallow') && h.type === 'holy') f.mark = Math.max(f.mark, 3);
  if (on(g, 'shards') && !f.cds.shards) {
    f.cds.shards = 1.2; const a = Math.atan2(f.y - g.hero.y, f.x - g.hero.x), d = might(g, 'pierce') * 0.5;
    for (let i = -2; i <= 2; i++) { const b = a + i * 0.26; g.shoot({ team: 'hero', x: f.x, y: f.y, z: 14, vx: Math.cos(b) * 420, vy: Math.sin(b) * 420, r: 7, hit: { dmg: d, type: 'pierce', far: true, push: 50, poise: 8 }, life: 0.42, pierce: 1, chain: 0, ret: false, look: 'bone', home: 0 }).seen.add(f.id); }
  }
}
export function virtueOnKill(g: Game, f: Foe, h: Hit): void {
  const { x, y } = f, w = g.stats.wpn;
  if (on(g, 'stray') && ready(g, 'stray', 0.3)) {
    const q = g.foesNear(x, y, 240).filter((o) => o !== f && o.state !== 'dead' && !o.hidden && o.state !== 'sleep').sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y))[0];
    if (q) { const a = Math.atan2(q.y - y, q.x - x) + 0.7; g.fx({ k: 'crowd', art: 'strayed', x, y, r: 20 }); g.shoot({ team: 'hero', x, y, z: 18, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 9, hit: { dmg: might(g, 'holy') * 0.9, type: 'holy', far: true, push: 50, poise: 14 }, life: 1.4, pierce: 0, chain: 0, ret: false, look: 'wisp', home: 8, through: true }); }
  }
  // 骨の爆ぜが別の爆ぜを呼ぶと、一撃で群れが消える。自分の手で倒した時だけにする。
  if (on(g, 'ossuary') && !h.far && ready(g, 'ossuary', 0.25)) g.after(0.08, () => { strike(g, circle(x, y, 52), { dmg: might(g, 'blunt') * 0.8, type: 'blunt', far: true, push: 120, poise: 20 }, { los: false }); g.fx({ k: 'burst', art: 'charnel', x, y, r: 48, type: 'blunt' }); });
  if (on(g, 'pyre') && f.burnT > 0 && ready(g, 'pyre', 0.4)) { g.patch('fire', x, y, 34, 3.5, { dmg: might(g, 'fire') * 0.3, type: 'fire', far: true, burn: w * 0.2, poise: 3 }, 0.45); g.fx({ k: 'blast', art: 'bier', x, y, r: 34, type: 'fire' }); }
  if (on(g, 'bloom') && f.rotT > 0 && ready(g, 'bloom', 0.5)) { strike(g, circle(x, y, 62), { dmg: might(g, 'taint') * 0.5, type: 'taint', far: true, root: 1.2, rot: w * 0.06 }, { los: false }); g.fx({ k: 'roots', art: 'rootring', x, y, r: 58, type: 'taint' }); }
  if (on(g, 'tally') && !(g.hero.buffs.tally > 0)) { const n = (g.works.tally = (g.works.tally ?? 0) + 1); if (n >= 6) { g.works.tally = 0; g.buff('tally', 12); g.fx({ k: 'post', art: 'notches', x: g.hero.x, y: g.hero.y, r: 22 }); } }
  if (g.works.bounty === f.id) { for (const k in g.hero.cds) if (!k.startsWith('v.')) g.hero.cds[k] = 0; g.gainSpirit(20); g.works.bounty = 0; g.hero.cds['v.bounty'] = 2.5; g.fx({ k: 'execute', art: 'payout', x: f.x, y: f.y, r: 26 }); }
}
/** 打たれた時。d は受けるダメージ。 */
export function virtueOnHurt(g: Game, d: number, fx: number, fy: number): void {
  const h = g.hero, st = g.stats;
  if (on(g, 'furnace') && d >= st.hp * 0.08 && ready(g, 'furnace', 5)) g.after(0.06, () => { strike(g, circle(h.x, h.y, 92), { dmg: might(g, 'fire') * 1.4, type: 'fire', far: true, push: 170, poise: 34, burn: st.wpn * 0.4 }, { from: h }); g.fx({ k: 'blast', art: 'furnace', x: h.x, y: h.y, r: 84, type: 'fire' }); });
  if (on(g, 'window') && h.hp - d < st.hp * 0.5 && h.hp > d && ready(g, 'window', 20)) g.after(0.02, () => g.ward(st.hp * 0.3, 8, 'panes'));
  if (on(g, 'spines') && (g.works.spines = (g.works.spines ?? 0) + 1) >= 4) { g.works.spines = 0; const p = might(g, 'pierce') * 0.9; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.shoot({ team: 'hero', x: h.x, y: h.y, z: 13, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, r: 8, hit: { dmg: p, type: 'pierce', far: true, push: 90, poise: 16 }, life: 0.4, pierce: 2, chain: 0, ret: false, look: 'quill', home: 0 }); } g.fx({ k: 'burst', art: 'impale', x: h.x, y: h.y, r: 40, type: 'taint' }); }
  if (on(g, 'gatewall')) { const a = Math.atan2(fy - h.y, fx - h.x), q = a - h.aim; if (Math.cos(q) > 0.3 && ready(g, 'gatewall', 4)) { strike(g, arc(h.x, h.y, a, 74, 1.9), { dmg: might(g, 'blunt') * 0.8, type: 'blunt', far: true, push: 300, poise: 60, stop: 4 }, { from: h }); g.fx({ k: 'cone', art: 'portcullis', x: h.x, y: h.y, a, r: 66, type: 'blunt' }); } }
}
/** 技を使う時。威力に掛ける数と、もう一度出すかを返す。cost は払う気力。 */
export function virtueSkill(g: Game, cost: number): { k: number; twice: boolean; free: boolean } {
  const h = g.hero, out = { k: 1, twice: false, free: false };
  if (h.buffs.tally > 0) { h.buffs.tally = 0; out.free = true; out.k *= 1.4; }
  if (on(g, 'pawned') && !out.free && cost > h.spirit) { const d = Math.min(h.hp - 1, ((cost - h.spirit) / g.stats.spirit) * g.stats.hp * 0.6); h.hp -= d; out.k *= 1.2; g.fx({ k: 'bloodpay', x: h.x, y: h.y, n: d }); }
  if (on(g, 'belfry') && h.spirit >= g.stats.spirit - 0.5 && ready(g, 'belfry', 3)) g.after(0.12, () => { strike(g, circle(h.x, h.y, 96), { dmg: might(g, 'holy') * 0.6, type: 'holy', far: true, push: 60, poise: 60, stop: 3 }, { from: h }); g.fx({ k: 'bell', art: 'belfry', x: h.x, y: h.y, r: 96, type: 'holy' }); g.fx({ k: 'ring', art: 'jackdaws', x: h.x, y: h.y, r: 90 }); });
  if ((g.works.still ?? 0) >= 1 && ready(g, 'sentry', 5)) { out.twice = true; g.works.still = 0; }
  if (on(g, 'piledriver')) g.buff('pile', 4);
  return out;
}
/** 気力が足りなくても技を出せるか。押しっぱなしで攻撃できるので、下限が低いと、払い続けて次の一打で倒れる。 */
export const canPawn = (g: Game, cost: number): boolean => g.hero.buffs.tally > 0 || (on(g, 'pawned') && g.hero.hp > ((cost - g.hero.spirit) / g.stats.spirit) * g.stats.hp * 0.6 + g.stats.hp * 0.4);
export function virtueFlask(g: Game): void {
  const h = g.hero;
  if (on(g, 'quack')) { strike(g, circle(h.x, h.y, 80), { dmg: g.stats.wpn * 0.3, type: 'blunt', far: true, push: 260, poise: 30 }, { from: h }); g.patch('smoke', h.x, h.y, 72, 5, { dmg: 0, type: 'fire', slow: 1.2, far: true }, 0.5); g.fx({ k: 'smokeout', art: 'tonic', x: h.x, y: h.y, r: 78 }); }
  if (on(g, 'nightwatch')) { g.buff('watch', 8); g.fx({ k: 'post', art: 'lantern', x: h.x, y: h.y, r: 24 }); }
}
/** 毎更新。立ち止まり・囲まれ・賞金首を見る。 */
export function virtueTick(g: Game, dt: number): void {
  const h = g.hero, w = g.works;
  if (on(g, 'sentry')) {
    const was = w.still ?? 0; w.still = h.moving || h.act?.kind === 'dodge' ? 0 : was + dt;
    if (was < 1 && w.still >= 1 && !((h.cds['v.sentry'] ?? 0) > 0)) g.fx({ k: 'chargeup', art: 'footing', x: h.x, y: h.y, r: 24 });
  }
  if ((w.look = (w.look ?? 0) - dt) > 0) return;
  w.look = 0.4;
  if (on(g, 'rearguard')) { const n = g.foesNear(h.x, h.y, 105).filter((f) => f.state !== 'dead' && f.state !== 'sleep' && !f.hidden).length; if (n >= 4) { g.gainSpirit((7 + g.level * 0.05) * 2 * 0.4); g.fx({ k: 'crowd', art: 'lamps', x: h.x, y: h.y, r: 34 }); } }
  if (on(g, 'bounty')) {
    const cur = g.foes.find((f) => f.id === w.bounty && f.state !== 'dead');
    if (cur && hypot(cur.x - h.x, cur.y - h.y) < 420) { cur.mark = Math.max(cur.mark, 0.6); return; }
    w.bounty = 0; if ((h.cds['v.bounty'] ?? 0) > 0) return;
    let best: Foe | null = null, bs = -1;
    for (const f of g.foesNear(h.x, h.y, 320)) { if (f.state === 'dead' || f.state === 'sleep' || f.hidden || f.rank === 3 || !g.zone.sees(h.x, h.y, f.x, f.y)) continue; const s = f.rank * 1000 + f.max * 0.5 + hypot(f.x - h.x, f.y - h.y); if (s > bs) { bs = s; best = f; } }
    if (best) { w.bounty = best.id; best.mark = 0.6; g.fx({ k: 'chargeup', art: 'posted', x: best.x, y: best.y, z: 48 }); }
  }
}
