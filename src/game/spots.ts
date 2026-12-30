// 触れて動かす物：櫃・仕掛け・人・前哨・道。印（flags）を立てるだけにして、置き直しは印から行う。
import type { Game } from './game';
import type { Foe, Mat, StatKey } from './types';
import { FOES } from './foes';
import { regrow, seedlings } from '../world/regrow';
import { payDust, purse, visitStall } from './craft';
import type { Spot, Portal } from '../world/zone';
import { earnsExtra, giftsOf, spoilsOfRaid } from './rewards';
import { makeItem } from './gear';
import { grantPoint } from './talents';
import { LEVEL_CAP } from './scale';
import { LANDS } from './places';
import { TAINT_IDS } from './taints';
import { PEOPLE, NOTES, KEEPS, type TalkLine } from './story';
import { hasErrand, teach } from './keeps';
import { hordeKind, type Horde, type HordePlan } from './hordes';
import { dropUnique, prize } from './death';
import { mechOf } from './mechanisms';
import { rouse } from './paths/wayside';

export const flagOf = (g: Game, s: Spot): string => `${g.zone.id}/${s.id}`;
const ONCE = new Set(['work', 'chest', 'lower', 'pull', 'light', 'bell', 'break', 'cut', 'snuff', 'crank', 'turn', 'relic', 'altar', 'free', 'keep']);

export function spotShown(g: Game, s: Spot): boolean {
  if (s.when && !has(g, s.when)) return false;
  if (s.unless && has(g, s.unless)) return false;
  if (s.kind === 'keep' && g.flags[`got:${s.data}`]) return false; // 頼まれた品は、深い夜でも二つは出ない
  if (ONCE.has(s.kind) && g.flags[flagOf(g, s)]) return false;
  if (s.kind === 'post') return !guarded(g, s);
  return true;
}
/** 操作できなくなっても、仕掛けそのものは残る。持ち出した物や移動中の物だけを外す。 */
export function spotLook(g: Game, s: Spot, shown = spotShown(g, s), used = !!g.flags[flagOf(g, s)]): Spot['look'] {
  if (shown) return s.look;
  // 深い夜で土地の印が消えても、拾った品だけは戻らない。
  if (s.kind === 'keep') return g.flags[`got:${s.data}`] ? s.after : undefined;
  if (s.kind === 'work' || s.kind === 'handle') {
    if (s.when && !has(g, s.when)) return s.before;
    return used ? s.after : s.other ?? s.after;
  }
  if (s.kind === 'pull' || s.kind === 'relic') return undefined;
  return used ? s.after ?? s.look : s.kind === 'post' ? s.look : undefined;
}

/** 印の名前は、区画の中の物（id）か、全体の物（: を含む）。 */
export const has = (g: Game, name: string): boolean => !!(name.includes(':') ? g.flags[name] : g.flags[`${g.zone.id}/${name}`]);
const guarded = (g: Game, s: Spot): boolean => g.zone.packs.some((p, i) => p.guard === `post:${s.data}` && g.foes.some((f) => f.pack === i + 1 && f.state !== 'dead'));

export function useSpot(g: Game, s: Spot): void {
  if (ONCE.has(s.kind) && !spotShown(g, s)) return;
  const key = flagOf(g, s), at = { x: s.x, y: s.y + 6 };
  switch (s.kind) {
    case 'chest': {
      g.flags[key] = 1; g.fx({ k: 'chest', x: s.x, y: s.y, n: +(s.data ?? 1) });
      const tier = +(s.data ?? 1), lv = g.zoneLevel();
      // 物資の小箱と、守られた宝を分ける。一箱の中で三本を比べさせず、奥の箱ほど良い一品を入れる。
      if (tier >= 2 || g.rng.chance(0.54)) {
        const rank = tier > 2 ? 2 : tier === 2 ? g.rng.chance(0.22 + g.luck() * 0.15) ? 2 : 1 : undefined;
        g.dropItem(at.x, at.y, makeItem(g.rng, { level: lv, gifts: giftsOf(g.zone.id), luck: g.luck(), rank }));
      }
      for (let i = 0; i < 2 + tier; i++) g.dropMat(at.x, at.y, g.rng.pick(['wood', 'stone', 'iron', 'dust'] as const), g.rng.int(3, 6));
      if (g.rng.chance(tier > 2 ? 0.14 : tier === 2 ? 0.026 : 0)) dropUnique(g, at.x, at.y, lv);
      return;
    }
    case 'note': g.flags[`read:${s.data}`] = 1; if (NOTES[s.data!]) g.ask({ kind: 'note', id: s.data! }); return;
    case 'npc': g.ask({ kind: 'talk', id: s.data! }); return;
    case 'rest': if (g.horde) { if (g.horde.lull > 1) g.horde.lull = 1; return; } g.ask({ kind: 'rest', id: 'lamp' }); return;
    case 'gate': {
      if (g.horde || g.boss) { g.note(g.horde ? '大群の間は、ここを離れられない' : '主が道を塞いでいる', 'warn'); return; }
      // 東へ直行した人も、前哨から帰った後に初めて棺の中を見られる。
      const first = !g.flags['home/coffin'];
      g.flags['home/coffin'] = 1;
      g.ask({ kind: 'travel', id: 'gate', data: first ? 'coffin' : undefined });
      return;
    }
    case 'remains': g.ask({ kind: 'remains', id: s.data! }); return;
    case 'post':
      if (g.flags[`post:${s.data}`] === 1) { if (!g.boss) g.ask({ kind: 'travel', id: 'post' }); return; }
      g.flags[`post:${s.data}`] = 1; g.fx({ k: 'post', x: s.x, y: s.y }); g.note('前哨に灯がともった。門から行き来できる。', 'place'); wakeBy(g, 'post');
      g.hero.flasks = g.stats.flask; g.hero.hp = g.stats.hp;
      return;
    case 'trade': visitStall(g, s.data!); g.ask({ kind: 'trade', id: s.data! }); return;
    case 'taken': return;
    // 頼まれた品・名残の品。全体の印になる。
    case 'keep': g.flags[`got:${s.data}`] = 1; g.flags[key] = 1; g.fx({ k: 'takekeep', x: s.x, y: s.y }); g.note(`「${KEEPS[s.data!] ?? s.data}」を拾った。手記の「探し物」に記した。`, 'info'); return;
    default: {
      if (ONCE.has(s.kind)) g.flags[key] = 1;
      if (mechOf(g.zone.id)?.use?.(g, s) === false) {
        if (ONCE.has(s.kind)) delete g.flags[key];
        return;
      }
      // 薬が足りない等で取り消した作業は、瓶を置いた音まで鳴らさない。
      if (!ONCE.has(s.kind) || g.flags[key]) g.fx({ k: 'mech', x: s.x, y: s.y, text: s.kind, type: s.id });
      if (s.kind === 'work') rouse(g, s.id); else wakeBy(g, s.id);
    }
  }
}
/** 仕掛けで起きる群れを、地から起こす。 */
export function wakeBy(g: Game, id: string): void {
  g.zone.packs.forEach((p, i) => { if (p.wake === id && g.cleared[g.zone.id]?.[i] === undefined && !g.waking.has(i + 1) && !g.foes.some((f) => f.pack === i + 1 && f.state !== 'dead')) g.spawnPack(i, true); });
}

export function usablePortal(g: Game, p: Portal): string {
  if (g.horde) return '大群の間は、ここを離れられない';
  if (g.boss) return '主が道を塞いでいる';
  if (p.need && !has(g, p.need)) {
    if (p.need.startsWith('land:')) {
      const before = LANDS[LANDS.findIndex(l => 'land:' + l.id === p.need) - 1];
      if (before) return g.flags['slain:' + before.lord] ? '次の大群を退ければ道が開く' : `「${before.name}」の主を倒し、その後の大群を退けると開く`;
    }
    if (p.need.startsWith('slain:')) {
      const id = p.need.slice(6);
      if (g.tracks[id] === g.zone.id && FOES[id]) return `「${FOES[id].name}」を倒すと開く`;
      return 'この場所の主を倒すと開く';
    }
    if (p.need === 'drained') return '階段は水の底だ。水が引くのを待つか、巻上機を探す';
    if (p.need === 'eleventh') return '寝台が蓋になっている。帳場の宿帳か、裏の戸を調べる';
    if (p.need === 'ticket') return '白い札を差し込む隙間がある';
    if (p.need.startsWith('won:')) {
      const owner = g.zone.packs.find(q => q.guard === p.need!.slice(4))?.name;
      if (owner) return '「' + owner + '」と、その手勢を倒して進む';
    }
    return '塞がっている';
  }
  return '';
}

export function onZoneEnter(g: Game): void {
  revive(g);
  mechOf(g.zone.id)?.enter?.(g);
  // 弔いも宿しもせずに去った主の亡骸は、倒れた所に残っている。
  for (const p of g.zone.packs) if (p.boss && g.flags[`slain:${p.boss}`] && !g.flags[`done:${p.boss}`]) g.zone.spots.push(remainsOf(p.boss, p.x, p.y));
}
const remainsOf = (id: string, x: number, y: number): Spot => ({ id: `remains-${id}`, kind: 'remains', x, y, r: 34, label: '亡骸の前に立つ', data: id, unless: `done:${id}` });

/** 主を倒した。亡骸の前で、弔うか宿すかを選べるようになる。 */
export function onBossDead(g: Game, f: Foe): void {
  const id = f.boss!, first = !g.flags[`slain:${id}`];
  g.flags[`slain:${id}`] = g.flags[`known:${id}`] = 1; // known は深い夜でも消えず、鍛冶場で主の品を打てる
  if (g.zone.packs.every((p) => !p.boss || g.flags[`slain:${p.boss}`])) g.flags[`site:${g.zone.id}`] = 1;
  g.fx({ k: 'bossdead', x: f.x, y: f.y, text: id, a: f.heading, ...(FOES[id].nobody ? { type: 'spirit' } : {}) });
  if (g.depth) dropUnique(g, f.x, f.y, f.level);
  g.zone.spots.push(remainsOf(id, f.x, f.y));
  const land = LANDS.findIndex((l) => l.lord === id);
  if (land >= 0 && g.nextLand()) { g.note('土地の主を倒した。次の大群を退ければ、先の道が開く。', 'place'); if (first && !(g.plan?.day === g.day && !g.flags[`horde:${g.day}`])) g.schedule(1); }
  mechOf(g.zone.id)?.boss?.(g, f);
}

/** 主ごとの、弔った時に残る小さな力。 */
export const RITE: Record<string, readonly [StatKey, number]> = {
  headsman: ['critDmg', 12], warden: ['armor', 25], swordheap: ['dmg', 5], rider: ['move', 3], toller: ['spiritRegen', 10], plague: ['heal', 12], root: ['hpPct', 5], lampkeeper: ['spirit', 12],
  quarry: ['poiseDmg', 12], bones: ['hp', 40], stargazer: ['area', 5], manor: ['speed', 4], reliquary: ['resist', 6], bishop: ['dmg', 6], firstkeeper: ['hpPct', 6],
  turnkey: ['poise', 6], undersong: ['resist', 5], ferryman: ['regen', 1], broodmother: ['dmg', 4], foreman: ['blunt', 10], fallenstar: ['crit', 3], nurse: ['burn', 15], nameless: ['critDmg', 15],
  ropewife: ['cost', 4], swordchild: ['cut', 8], pierman: ['armor', 20], wickman: ['fire', 10], heartward: ['hp', 35],
};
/** 主ごとに、宿せる穢れ。 */
export const BOSS_TAINT: Record<string, string> = {
  headsman: 'rage', warden: 'weight', swordheap: 'grudge', rider: 'fever', toller: 'cold', plague: 'hunger', root: 'root', lampkeeper: 'voices', quarry: 'weight', bones: 'voices', stargazer: 'cold', manor: 'hunger', reliquary: 'voices', bishop: 'cold', firstkeeper: 'rage',
  turnkey: 'weight', undersong: 'voices', ferryman: 'cold', broodmother: 'hunger', foreman: 'weight', fallenstar: 'fever', nurse: 'grudge', nameless: 'voices',
  ropewife: 'root', swordchild: 'grudge', pierman: 'weight', wickman: 'fever', heartward: 'hunger',
};
// 同じ主を弔うたびに増分が減る。遺体の前で選ぶときにも実際の値を見せる。
export function nextRite(g: Game, id: string): [StatKey, number] {
  const n = (g.flags[`rite:${id}`] ?? 0) + 1, [stat, v] = RITE[id];
  return [stat, Math.round((v * 10) / n ** 2) / 10];
}
/** 亡骸を弔う：消えない小さな力と、その者がもう大群に加わらない安心。宿せる力は失う。 */
export function buryBoss(g: Game, id: string): void {
  if (g.flags[`done:${id}`]) return;
  g.flags[`done:${id}`] = 1; g.flags[`buried:${id}`] = 1; g.flags.buried = (g.flags.buried ?? 0) + 1;
  const rite = nextRite(g, id), key = `rite:${id}`;
  if (rite[1] > 0) {
    g.flags[key] = (g.flags[key] ?? 0) + 1;
    g.rites.push(rite); g.refresh();
  }
  g.fx({ k: 'bury', x: g.hero.x, y: g.hero.y, text: id });
  settled(g, id);
}
/** 土地の主の始末がついた。土地が息を吹き返すのを、時を早めて見せる。 */
function settled(g: Game, id: string): void { if (LANDS.some((l) => l.lord === id && l.id !== 'city')) { revive(g); if (!g.depth) g.ask({ kind: 'lapse', id }); } }
/** 土地の主を倒した所は、弔えば深く、穢れを宿せば浅く、緑が戻る。 */
export function revive(g: Game): void {
  const l = LANDS.find((q) => q.at === g.zone.id); if (!l || !g.flags[`done:${l.lord}`] || l.id === 'city') return;
  const p = g.zone.packs.find((q) => q.boss === l.lord)!, k = g.flags[`buried:${l.lord}`] ? 0.75 : 0.4;
  seedlings(g.zone, p.x, p.y, REGROW_R); regrow(g.zone, p.x, p.y, REGROW_R, k);
}
export const REGROW_R = 760;
/** 穢れを宿す：装備に付ける強い力と代わりの重さ。眠れなかった者は、大群を率いて戻ることがある。 */
export function bindBoss(g: Game, id: string): void {
  if (g.flags[`done:${id}`]) return;
  g.flags[`done:${id}`] = 1; g.flags[`bound:${id}`] = 1; g.taints.push(BOSS_TAINT[id]);
  g.fx({ k: 'bind', x: g.hero.x, y: g.hero.y, text: BOSS_TAINT[id] });
  settled(g, id);
}
/** 結末を選んだ後の「深い夜」：主と群れと仕掛けが戻り、どこも強くなる。身につけた物・本拠地・開いた土地は残る。 */
export function deepen(g: Game): void {
  g.depth++; g.lastFall = null;
  for (const k of Object.keys(g.flags)) {
    // 夜に倒した相手をもう一度探させない。知らせにまだ戻っていなくても報酬を受け取れる。
    if (k.startsWith('won:hunt/') || k.startsWith('met:hunt/')) continue;
    if (/^(slain|done|buried|bound|won|site|horde|lord):/.test(k) || (k.includes('/') && !k.startsWith('home/'))) delete g.flags[k];
  }
  g.cleared = {}; g.named = {}; g.enter('home'); g.schedule(2);
}
/** 名のある敵の亡骸。弔えば経験と残滓、宿せば穢れが一つ。 */
export function settleNamed(g: Game, dropId: number, bury: boolean): void {
  const i = g.drops.findIndex((d) => d.id === dropId); if (i < 0) return;
  const d = g.drops[i]; g.drops.splice(i, 1);
  const left = g.named[g.zone.id], k = left?.findIndex((q) => q.x === d.x && q.y === d.y) ?? -1; if (k >= 0) left!.splice(k, 1);
  if (bury) { g.gainXp(40 + d.n * 16); g.gain('dust', 6); g.hero.flasks = g.stats.flask;  g.fx({ k: 'bury', x: d.x, y: d.y }); } else {
    const t = g.rng.pick(TAINT_IDS); g.taints.push(t); g.hero.hp = Math.max(1, g.hero.hp * 0.5); g.fx({ k: 'bind', x: d.x, y: d.y, text: t });
  }
}

/** 大群を退けた報い。 */
export function rewardHorde(g: Game, h: Horde, plan: HordePlan): void {
  // 防衛だけで鍛冶でも探索でも届かない段階の装備を得ると、深い夜で拾う品が見劣りする。
  const { x, y } = g.zone.mark('in'), lv = Math.min(LEVEL_CAP, h.level + 1), keep = h.hp / h.max;
  const talent = grantPoint(g);
  g.fx({ k: 'hordewon', x: h.x, y: h.y, text: hordeKind(h.kind).name, talent });
  const n = 2 + (earnsExtra(h.hp, h.max) ? 1 : 0) + (plan.big ? 1 : 0);
  const find = spoilsOfRaid(hordeKind(h.kind));
  for (let i = 0; i < n; i++) {
    const item = i === 1 ? prize(g, lv, find) :
      makeItem(g.rng, { level: lv, gifts: giftsOf('home'), base: i === 0 ? g.family() : undefined, rank: 2 });
    g.dropItem(x, y, item);
  }
  dropUnique(g, x, y, lv);
  for (const m of ['wood', 'stone', 'iron', 'dust'] as const) g.store[m] += Math.round((12 + lv * 1.6) * (0.6 + keep * 0.6));
  g.gainXp(130 + lv * 45);
  const next = g.nextLand();
  if (next) {
    g.flags[`land:${next.id}`] = 1;
    g.note(`${next.name}への道が開いた。`, 'place');
    g.fx({ k: 'landopen', x: h.x, y: h.y, text: next.id });
  }
}
/** 灯のともった前哨と、本拠地の門。ここの間は歩かずに行き来できる。 */
export function posts(g: Game): string[] { return Object.keys(g.flags).filter((k) => k.startsWith('post:') && g.flags[k] === 1).map((k) => k.slice(5)); }
/** 話す：まだ言っていないことを先に、なければいつもの言葉を。 */
export interface Said { name: string; lines: readonly string[]; who: string; i: number; choose?: TalkLine['choose'] }
const allOf = (g: Game, names: string): boolean => names.split(' ').every((n) => !!g.flags[n]);
export function talk(g: Game, id: string): Said {
  const p = PEOPLE[id], plan = g.plan;
  if (hasErrand(id)) g.flags['spoke:' + id] = 1;
  for (let i = 0; i < p.talk.length; i++) {
    const t = p.talk[i];
    if (t.once && g.flags[`said:${t.once}`]) continue;
    if (t.origin && t.origin !== g.origin) continue;
    if (t.when && !allOf(g, t.when)) continue;
    if (t.unless && t.unless.split(' ').some((n) => g.flags[n])) continue;
    // 見張りは、前の日から大群の兆しを告げる。
    if (id === 'lookout' && plan && plan.day - g.day <= 1 && !t.once) { const k = hordeKind(plan.kind); return { name: p.name, lines: [k.sign, k.hint], who: id, i }; }
    if (t.seek) g.flags['asked:' + t.seek] = 1;
    if (!t.choose) { if (t.once) g.flags[`said:${t.once}`] = 1; give(g, t.give); }
    return { name: p.name, lines: t.lines, who: id, i, ...(t.choose ? { choose: t.choose } : {}) };
  }
  return { name: p.name, lines: ['……'], who: id, i: -1 };
}
/** 払う物が足りるか（足りない答えは選べない）。 */
export const affordable = (g: Game, what?: string): boolean => { const m = /pay:dust:(\d+)/.exec(what ?? ''); return !m || purse(g) >= +m[1]; };
/** 選んだ答え。選ぶまでは、何度でも同じことを聞かれる。 */
export function choose(g: Game, s: Said, k: number): readonly string[] {
  const t = PEOPLE[s.who].talk[s.i], c = t.choose![k];
  if (!affordable(g, c.give)) return ['……残滓が足りない。'];
  if (t.once) { if (g.flags[`said:${t.once}`]) return []; g.flags[`said:${t.once}`] = 1; }
  give(g, c.give);
  if (t.seek) g.flags['answer:' + t.seek] = k + 1;
  return c.lines;
}
/** 人から受け取る物（story.ts の give）。 */
export function give(g: Game, what?: string): void {
  if (!what) return;
  const h = g.hero;
  for (const w of what.split(' ')) {
    const [k, a, b] = w.split(':');
    switch (k) {
      case 'skill': teach(g, a); break;
      case 'join': g.flags[`join:${a}`] = 1; g.note(`${PEOPLE[a].name}が、本拠地へ向かった。`, 'place'); break;
      case 'heirloom': g.dropItem(h.x, h.y + 8, makeItem(g.rng, { level: g.level, kind: 'ring', rank: 2, gifts: giftsOf(g.zone.id) })); break;
      case 'taint': g.taints.push(b || a || g.rng.pick(TAINT_IDS)); g.note('穢れを受け取った。鍛冶場で装備に宿せる。', 'info'); break;
      case 'unique': dropUnique(g, h.x, h.y + 8, Math.max(g.level, g.zone.level)); break;
      case 'rite': g.rites.push([a as StatKey, +b]); g.refresh(); break;
      case 'flag': g.flags[w.slice(5)] = 1; break;
      case 'pay': payDust(g, +b); break;
      default: g.gain(k as Mat, +a); g.fx({ k: 'takemat', x: h.x, y: h.y, n: +a, text: k });
    }
  }
  // いま片付いた頼みで、置いてある物の見え方が変わる。
}
export { PEOPLE };
