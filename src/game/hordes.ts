// 大群。毎回違う性格を持ち、前の日に見張りが兆しを告げる。どの守り方にも効かない相手がいる（設計書「拠点と大群」）。
import { delay, entry, reinforcements, type Company, type Mix } from './retinues';
import { Approaches, type Incursion } from './approach';
import { GIANTS, standingRoom } from './giants';
import { advanceSiege, siege, UNTIE, type Siege } from './siege';
import { FIRE_MAX, postsAtDusk } from './kindling';
import type { Game } from './game';
import type { BuildKind, Foe } from './types';
import { makeFoe } from './foe-ai';
import { HORDE_AT } from './clock';
import { hypot } from '../core/math';

export interface HordeKind {
  id: string;
  name: string;
  /** 前の日の兆し（見張りの言葉）。 */
  sign: string;
  hint: string;
  /** 出てくる者と重み。 */
  mix: Mix;
  /** 数の倍率。 */
  n: number;
  /** 一度に来る道の数。 */
  roads: number;
  from: number;
  rank?: number;
  /** 地方の大群。通って来る道と姿に合わせた巨体が一度だけ混じる。 */
  front?: { land: string; giant: string; road: number };
}
export const HORDES: readonly HordeKind[] = [
  { id: 'herd', name: '帰り道の群れ', sign: '道の先で、砂埃が立っている。足並みは揃っていない。', hint: '数で押してくる。杭の床と油火が効く。', mix: [['zombie', 6], ['skeleton', 2]], n: 1.25, roads: 2, from: 1 },
  { id: 'dogs', name: '痩せた獣の群れ', sign: '犬の声だ。柵の高さを、あいつらは気にしない。', hint: '柵も石壁も跳び越える。灯のそばに見張り台と罠を。', mix: [['dog', 7], ['zombie', 2], ['horse', 0.7]], n: 1.15, roads: 3, from: 1 },
  { id: 'breakers', name: '荷車の列', sign: '車輪の音がする。荷は積んでいない。', hint: '荷車は杭を踏み抜く。漁網を張るか、走る前に崩す。', mix: [['cart', 0.8], ['rammer', 1], ['zombie', 5], ['deadknight', 0.6]], n: 0.85, roads: 1, from: 4 },
  { id: 'archers', name: '遅れて来た弓兵', sign: '列を組んだまま死んだ連中だ。止まる場所を選んでいる。', hint: '道から灯を狙う。門で矢を受け、内側から弩で撃ち返せる。', mix: [['archer', 4], ['skeleton', 3], ['banner', 1]], n: 0.95, roads: 2, from: 3 },
  { id: 'wraiths', name: '名を呼ぶ者たち', sign: '風もないのに、門の札が揺れた。', hint: '壁をすり抜け、刃も通りにくい。聖灯と、聖の一打を。', mix: [['wraith', 5], ['zombie', 2]], n: 0.9, roads: 3, from: 6 },
  { id: 'plague', name: '腹の膨れた列', sign: '風下が臭う。腹が鳴っているのは、生きているからじゃない。', hint: '倒すと爆ぜて穢れを残す。壁の近くで倒さない。', mix: [['bloated', 3], ['zombie', 4], ['crow', 2]], n: 0.95, roads: 2, from: 7 },
  { id: 'crows', name: '黒い空', sign: '今日は鳥がいない。みんな、どこかに集まっている。', hint: '空から来る。罠は踏まれない。見張り台と弓、広い技を。', mix: [['crow', 7], ['hanged', 2], ['archer', 1]], n: 1.25, roads: 3, from: 5 },
  { id: 'under', name: '静かな夜', sign: '……何も見えない。何も聞こえない。そっちの方が嫌だ。', hint: '地の下から、壁の内に出る。灯のそばを離れない。', mix: [['worm', 2.4], ['beetle', 4], ['zombie', 2]], n: 0.68, roads: 3, from: 10 },
  { id: 'march', name: '崩れない隊列', sign: '太鼓だ。叩いている者がいる。', hint: '旗持ちが全体を速め、強める。先に旗を折る。', mix: [['deadknight', 2.4], ['banner', 1], ['skeleton', 4], ['archer', 2]], n: 0.85, roads: 1, from: 9, rank: 1 },
  { id: 'hunt', name: '月の獣', sign: '群れの足跡が、人の足跡から始まっている。', hint: '人狼は壁を跳び越えてこちらを狙う。灯のそばで待たず、罠の上へ誘う。', mix: [['werewolf', 1.2], ['dog', 5]], n: 0.8, roads: 2, from: 14 },
  { id: 'iron', name: '歩く空き殻', sign: '鎧の音だけがする。中身の足音がない。', hint: '硬く、壁を壊す。打の一打と、崩す技が通る。', mix: [['armor', 2.4], ['beetle', 3], ['wraith', 1]], n: 0.75, roads: 2, from: 17 },
  { id: 'harvest', name: '刈り入れ', sign: '麦畑を鎌が動いている。小屋の屋根より高い所を。', hint: '鼠は隊列の反対側から来る。道に罠を置き、落穂拾いが袋を開く前に仕留める。', mix: [['gleaner', 2.1], ['zombie', 4], ['rat', 3], ['pavise', 0.65]], n: 0.83, roads: 2, from: 4, front: { land: 'field', giant: 'harrow', road: 0 } },
  { id: 'shoal', name: '西の川上り', sign: '橋の裏に、舟底を擦った跡がある。', hint: '蛭を運び油火を消す波は、門を通る。柵か石壁で止め、灯の緑の印は回避で消せ。', mix: [['stilt', 1.5], ['leech', 3], ['zombie', 3.6], ['boglight', 1.35]], n: 0.82, roads: 1, from: 8, front: { land: 'marsh', giant: 'keel', road: 1 } },
  { id: 'bellows', name: '火床の行軍', sign: '坑夫が炉を運んでくる。鉤を掛けられたら、荷を引くのはこっちだ。', hint: '鎖が張ると弩も射手も止まる。飛び越えて切るか、坑夫の膝を折れ。', mix: [['climber', 1], ['coal', 1.6], ['kite', 1.2], ['skeleton', 3.6]], n: 0.68, roads: 2, from: 15, front: { land: 'high', giant: 'kiln', road: 2 } },
  { id: 'vespers', name: '晩課', sign: '聖都の葬列だ。担いでいる棺の数が、ここからでも分かる。', hint: 'オルガンの音は柵や石壁で遮れる。歌い終わる前に骸を使えば手は出ない。', mix: [['penitent', 1.5], ['organ', 0.75], ['hand', 2.7], ['skeleton', 3.3]], n: 0.61, roads: 1, from: 20, front: { land: 'city', giant: 'shrinebearer', road: 2 } },
];
export const hordeKind = (id: string): HordeKind => HORDES.find((h) => h.id === id)!;

/** 実際に灯を脅かした者と迎撃の結果。発射は一本、命中は貫いた人数で数える。 */
// 敵を何体倒したかだけでは、組んだ壁と今の得物の相性が分からない。
// 寄せの初めに使える手だけ 0 を残す。途中で持ち替えて働いた手はその場で加える。
export type Hand = 'filled' | 'fronts' | 'reflected' | 'banks' | 'turned' | 'through' | 'pinned' | 'crashes' | 'cleared';
export interface BankMark {
  banks: number;
  hits: number;
  shards: number;
  /** 一度に何百本も返る。最後に届いた一帯だけを建築中に見せる。 */
  marks: { x: number; y: number; split: boolean }[];
}
export interface DefenseRecord {
  player: Partial<Record<Hand, number>>;
  day: number; kind: string; won: boolean;
  hp: number; max: number; dry: number; deaths: number;
  /** 灯を分けて残兵を焼いた分。敵の攻撃や復帰とは分けて記録する。 */
  vigil?: number;
  damage: Record<string, number>;
  traces: Incursion[];
  fired: Partial<Record<BuildKind, number>>;
  hits: Partial<Record<BuildKind, number>>;
  /** aided は仕掛け固有の成果。部材を取り付ける前の夜と、働かなかった夜を区別する。 */
  posts: Record<string, { fired: number; hits: number; aided?: number; bank?: BankMark }>;
}
export interface Horde {
  record: DefenseRecord;
  approaches: Approaches;
  reserves: (Company | undefined)[];
  kind: string;
  level: number;
  /** 出てくる途中の者と、もう一度起き上がる者の数（これが残る間は終わらない）。 */
  coming: number;
  /** 投げ終えた石、吐いた胆汁、膨れ屍の破裂。決着の前に、放った攻撃が届くのを待つ。 */
  pending: number;
  siege?: Siege;
  /** 灯（守る物）の所と、残り。 */
  x: number;
  y: number;
  r: number;
  hp: number;
  max: number;
  t: number;
  fire: number;
  nextSnuff?: number;
  nextFire: number;
  warned?: boolean;
  /** 寄せの番号（0 から）と、寄せごとの顔ぶれ。寄せと寄せの間は静まり、その間だけ直したり置いたりできる。 */
  bout: number;
  bouts: string[][];
  /** 静まっている残りの秒。0 なら寄せの最中。 */
  lull: number;
  /** いまの寄せの中の、波の番号と、まだ出ていない者。 */
  wave: number;
  left: string[];
  spawnT: number;
  roads: number[];
  /** 率いる主（宿した穢れの報い、または土地の節目）。 */
  lead: string | null;
  led: boolean;
  /** 最後の波が出てからの秒。 */
  last: number;
  /** 鐘を聞いてから、初めて灯を使う時刻。 */
  tollAt?: number;
  flareAt?: number;
  total: number;
}
export interface HordePlan { day: number; kind: string; roads: number[]; lead: string | null; big: boolean }

/** 見張りの報せが来てから決着まで。次々回の陣容を先に明かさない。 */
export function announced(g: Game): HordePlan | null {
  const p = g.plan;
  return p && p.day - g.day <= 1 && (g.horde || !g.flags['horde:' + p.day]) ? p : null;
}

/** 次の大群を決める。同じ性格を続けない。 */
export function planHorde(g: Game, day: number): HordePlan {
  const lv = hordeLevel(g);
  const eligible = HORDES.filter(h => h.from <= lv && (!h.front || h.front.land === 'field' || g.flags[`land:${h.front.land}`]));
  const pool = eligible.filter(h => !g.recentHordes.includes(h.id));
  const first = pool.find(h => h.front?.land === g.land().id && !g.flags[`met:${h.id}`]);
  const k = first && g.rng.chance(0.64) ? first : g.rng.pick(pool.length ? pool : eligible);
  const shuffled = g.rng.shuffle([0, 1, 2]);
  const roads = (k.front ? [k.front.road, ...shuffled.filter(r => r !== k.front!.road)] : shuffled).slice(0, k.roads);
  const big = !!g.nextLand();
  // 宿した主は、時々大群を率いて戻ってくる（弔えば来ない）。
  const bound = Object.keys(g.flags).filter((f) => f.startsWith('bound:')).map((f) => f.slice(6)).filter((b) => b !== 'root');
  const lead = bound.length && (big || g.rng.chance(0.35)) ? g.rng.pick(bound) : null;
  return { day, kind: k.id, roads, lead, big };
}
export const hordeLevel = (g: Game): number => Math.max(1, Math.min(g.level, g.landLevel()));

export function startHorde(g: Game, plan: HordePlan): Horde {
  const kind = hordeKind(plan.kind), level = hordeLevel(g), lamp = g.zone.mark('lamp');
  const count = Math.round((40 + Math.min(56, level * 3)) * kind.n * (plan.big ? 1.25 : 1) * (plan.lead ? 0.75 : 1));
  const shares = level < 6 && !plan.big ? [0.55, 0.65] : [0.5, 0.6, 0.75];
  const guests = reinforcements(g, kind.id, level);
  const reserves = shares.map((_, i) => i ? guests[i - 1] : undefined);
  const bouts = shares.map((share, i) => {
    const n = count * share;
    if (kind.front) {
      // どの地方にも同じ旗・門破り・弓兵を加えると、先に倒す相手がいつも同じになる。
      const last = i === shares.length - 1;
      const pack = g.rng.shuffle(deal(kind, n));
      if (i === shares.length - (plan.lead ? 2 : 1)) pack.splice(Math.ceil(pack.length * 0.38), 0, kind.front.giant);
      if (last && kind.id === 'vespers') pack.push('organ');
      return pack;
    }
    const guest = reserves[i];
    if (!guest) return g.rng.shuffle(deal(kind, n));
    const part = i === 1 ? 0.23 : 0.32;
    return g.rng.shuffle([...deal(kind, n * (1 - part)), ...deal(guest, n * part * guest.size / kind.n)]);
  }), list = bouts[0];
  const max = 900 * (1 + 0.1 * (level - 1));
  const record: DefenseRecord = { day: g.day, kind: plan.kind, won: false, max, hp: max, dry: 0, deaths: 0, damage: {}, player: { filled: 0 }, traces: [], fired: {}, hits: {}, posts: {} };
  postsAtDusk(g, record);
  return { record, approaches: new Approaches(lamp.x, lamp.y), reserves, kind: plan.kind, level, ...(kind.front ? { siege: siege() } : {}), x: lamp.x, y: lamp.y, r: 26, hp: max, max, t: 0, fire: FIRE_MAX, nextFire: 0, bout: 0, bouts, lull: 0, wave: 0, left: list, spawnT: 1.5, roads: plan.roads, lead: plan.lead, led: false, total: list.length, last: 0, coming: 0, pending: 0 };
}
/** 性格の重みどおりに、n ほどの顔ぶれを配る。 */
function deal(kind: { mix: Mix }, n: number): string[] {
  const sum = kind.mix.reduce((a, [, w]) => a + w, 0);
  return kind.mix.flatMap(([k, w]) => Array<string>(Math.max(1, Math.round((n * w) / sum))).fill(k));
}
export const comingCompany = (h: Horde): Company | undefined => h.reserves[h.bout + (h.lull > 0 ? 1 : 0)];

/** 大群の最中で、手を離せないか（静まっている間は違う）。 */
export const pressed = (g: Game): boolean => !!g.horde && g.horde.lull <= 0;

/** 次の寄せの来る道。一つずつずらし、三本とも使った後は二本に絞って押し寄せる。 */
export function nextRoads(h: Horde): number[] {
  const shifted = h.roads.map(r => (r + 1) % 3).slice(0, 2);
  // 真っすぐな列に弩を向けた夜は、次の寄せで横手にも道を開けられる。
  if (h.kind === 'march') return h.bout === 0 ? [shifted[0], h.roads[0]] : [shifted[0]];
  if (h.kind === 'under') return h.bout === 0 ? [h.roads[2] ?? shifted[0]] : [shifted[0], (shifted[0] + 1) % 3];
  if (h.kind === 'iron') return h.bout === 0 ? [shifted[0]] : [h.roads[0], ...shifted];
  if (h.kind === 'shoal') return [1, (h.bout === 0 ? 0 : 2)];
  if (h.kind === 'vespers') return h.bout === 0 ? [0] : [2, 1];
  return shifted;
}

export const roadsTo = (roads: readonly number[]): string => roads.map(i => ['農地', '沼', '高地'][i]).join('・');

// 西の橋は全員が川を上り切る前に次の波を送る。重い列は広い道を塞ぐ間を取る。
const BETWEEN: Record<string, number> = {
  harvest: 7.5, shoal: 6.8, dogs: 9, hunt: 9, crows: 11, under: 11, march: 16, breakers: 16, iron: 16,
};
const WAVES = 3, SHARES = [0.28, 0.34, 1];
/** 静まる長さ。壊れた壁を直し、二つ三つ置き足して、灯の前へ戻れるだけ。 */
export const LULL = 32;
// 最後の数体を探して夜を終えられないことがある。少数なら灯が焼き払う。
// 壁の外に群れを丸ごと残すと灯の方が先に消える。退けるほど次の一度の負担が減る。
export const SCATTERED = 3, LAST_CALL = 75, FLARE = 100;
const INTERVAL = 1.5;
export const flareStart = (h: Horde): number => h.tollAt ?? Math.max(FLARE, h.last + 5);
export const flareCost = (n: number): number => Math.min(0.12, Math.max(0, n - SCATTERED) * 0.0065);

function burnRemnants(g: Game, h: Horde, alive: number) {
  if (!alive || h.last < LAST_CALL) return;
  if (h.tollAt === undefined && alive > SCATTERED) {
    // 歌で起きた手などが、焼き払う寸前に四体目になることもある。
    // 鐘と同時に灯を使わない。増減を繰り返しても、猶予を延ばすのは一度だけ。
    h.tollAt = flareStart(h);
    g.note(`死者が多い。${SCATTERED}体まで減らせば、灯を削らずに焼き払える。`, 'warn');
    g.fx({ k: 'lastcall', x: h.x, y: h.y });
  }
  if (h.last < (h.tollAt ?? FLARE)) return;
  if (h.last >= (h.flareAt ?? FLARE)) {
    h.flareAt = h.last + INTERVAL;
    const cost = Math.min(h.hp, flareCost(alive) * h.max);
    if (cost > 0) {
      h.hp -= cost;
      h.record.vigil = (h.record.vigil ?? 0) + cost;
      g.fx({ k: 'lastfire', x: h.x, y: h.y, n: cost });
      if (h.hp <= 0) { g.endHorde(false); return; }
    }
  }
  for (const f of g.foes) if (f.horde && f.state !== 'dead' && (f.burnT <= 0 || f.burn < f.max * 0.06)) {
    f.burn = f.max * 0.06; f.burnKit = undefined;
    f.burnT = Math.max(f.burnT, 0.5);
  }
}

export function updateHorde(g: Game, dt: number): void {
  const h = g.horde;
  if (!h) return;
  h.t += dt;
  if (h.hp <= 0) { g.endHorde(false); return; }
  if (h.lull > 0) {
    if ((h.lull -= dt) > 0) return;
    postsAtDusk(g, h.record);
    h.roads = nextRoads(h);
    h.lull = 0; h.bout++; h.left = h.bouts[h.bout]; h.total = h.left.length; h.wave = 0; h.spawnT = 0.5; h.last = 0; h.tollAt = h.flareAt = undefined;
    g.fx({ k: 'hordestart', x: 0, y: 0, text: h.kind, n: h.bout + 1 });
  }
  if (h.fire < 1) h.record.dry += dt;
  if (h.siege) advanceSiege(g, h, h.siege, dt);
  if (g.tick % 3 === 0) h.approaches.watch(g.foes);
  const alive = g.foes.reduce((n, f) => n + (f.horde && f.state !== 'dead' ? 1 : 0), 0);
  if ((h.spawnT -= dt) <= 0 && h.left.length && h.wave < WAVES) {
    // 波は、前の波が減るか、時が経つと来る。最後の波がいちばん大きい。
    const share = SHARES[h.wave], n = Math.ceil(share === 1 ? h.left.length : h.total * share), road = h.roads[h.wave % h.roads.length];
    spawnWave(g, h, h.left.splice(0, n));
    const final = h.wave === WAVES - 1 && h.bout === h.bouts.length - 1 && !h.led;
    // 宿した主が率いない夜は、名のある者が最後の寄せの先に立つ。
    if (final && !h.lead) { h.led = true; const p = roadEnd(g, road), f = makeFoe(g, hordeKind(h.kind).mix[0][0], p.x, p.y, h.level, { rank: 2, horde: true }); f.state = 'chase'; f.leash = 1e9; g.foes.push(f); }
    if (final && h.lead) { h.led = true; const p = roadEnd(g, road), f = makeFoe(g, h.lead, p.x, p.y, h.level, { boss: h.lead }); f.boss = undefined; f.rank = 3; f.horde = true; f.noLoot = true; f.max = f.hp = f.max * 0.45; f.state = 'chase'; f.dmgK *= 0.8; g.foes.push(f); }
    h.wave++;
    // 三本の道には灯まで距離がある。犬や鳥と違って、荷車や重い列が着くまでには間がある。
    // 来ている途中の者がいるだけで次の一団まで繰り上げない。
    h.spawnT = BETWEEN[h.kind] ?? 13;
    g.fx({ k: 'wave', x: h.x, y: h.y, n: h.wave });
  } else if (h.left.length && alive + h.coming < 5) h.spawnT = Math.min(h.spawnT, 6);
  if (h.wave >= WAVES || !h.left.length) {
    h.last += dt;
    burnRemnants(g, h, alive);
    if (!g.horde) return;
  }
  if (!h.left.length && !h.coming && !alive && !g.foes.some((f) => f.horde && f.state !== 'dead')) {
    // 射手を倒しても最後の矢には間に割って入れる。反射して味方の矢になれば待つ必要はない。
    if (h.pending > 0 || g.shots.some(s => s.team === 'foe' && s.raider)) return;
    if (h.bout >= h.bouts.length - 1) { g.endHorde(true); return; }
    // 静まった。灯はいくらか持ち直し、薬も詰め直せる。
    h.record.traces = h.approaches.traces(h.bout);
    if (h.siege) h.siege = siege();
    h.lull = LULL; h.fire = Math.max(h.fire, FIRE_MAX / 2); h.hp = Math.min(h.max, h.hp + h.max * 0.15); g.hero.flasks = g.stats.flask;
    const guest = comingCompany(h);
    g.fx({ k: 'lull', x: h.x, y: h.y });
    g.note(guest ? `次は${guest.name}も来る。${guest.hint}` : '静まった。次の足音まで、少しある。', 'info');
  }
}
function roadEnd(g: Game, i: number): { x: number; y: number } { return g.zone.mark(`road${i}`); }
function spawnWave(g: Game, h: Horde, list: string[]): void {
  const lamp = { x: h.x, y: h.y }, kind = hordeKind(h.kind);
  const carrier = h.kind === 'harvest' ? list.indexOf('gleaner') : -1;
  h.coming += list.length;
  list.forEach((k, i) => {
    const p = roadEnd(g, entry(h.kind, h.roads, h.wave, k, i));
    let x: number, y: number;
    if (k === 'worm') { const a = g.rng.range(0, 6.283), d = g.rng.range(120, 230); x = lamp.x + Math.cos(a) * d; y = lamp.y + Math.sin(a) * d; } else { x = p.x + g.rng.range(-70, 70); y = p.y + g.rng.range(-70, 70); }
    let q = g.zone.near(x, y, 6);
    if (GIANTS[k]) {
      // 船底は西の川を渡る。他の者はその寄せの道に従う。巨体を出せる足場は道の中央にも確保してある。
      const mouth = k === 'keel' ? g.zone.bridges[0] ?? p : p;
      const spot = standingRoom(g.zone, k, mouth.x, mouth.y) ?? standingRoom(g.zone, k, p.x, p.y)
        ?? standingRoom(g.zone, k, q.x, q.y);
      if (spot) q = spot;
      else k = kind.mix[0][0]; // 巨体が立てない地図では、壁の中に出さず同じ列の先頭役で補う。
    }
    g.after(delay(h.kind, k, i), () => {
      if (g.horde !== h) return;
      h.coming--;
      const f: Foe = makeFoe(g, k, q.x, q.y, h.level, { horde: true, ...(GIANTS[k] ? { traits: [] } : kind.rank && g.rng.chance(0.18) ? { rank: 1 } : g.rng.chance(0.03 + h.wave * 0.012) ? { rank: 1 } : {}) });
      f.state = 'chase'; f.leash = 1e9;
      if (i === carrier) h.siege?.sacks.push({ bearer: f, left: UNTIE });
      if (GIANTS[k]) { f.heading = f.moveDir = Math.atan2(h.y - f.y, h.x - f.x); g.fx({ k: 'footfall', x: f.x, y: f.y, text: k }); }
      if (k === 'worm') { f.state = 'rise'; f.stateT = 0.9; f.pose = 'emerge'; f.poseT = 0; f.poseDur = 0.9; }
      g.foes.push(f);
    });
  });
}

/** 留守の間の大群。置いた物の強さで、どれだけ壊れるかが決まる。 */
export function resolveAway(g: Game): void {
  let power = 0;
  for (const b of g.structs) if (b.hp > 0) power += b.max * 0.4 + (['ballista', 'firepot', 'tower', 'holylamp', 'spikes'].includes(b.kind) ? b.max * 1.6 : 0);
  const need = 5200 * (1 + 0.12 * hordeLevel(g)), k = Math.max(0.25, Math.min(1, 1 - power / (need * 2.2)));
  for (const b of g.structs) { b.hp = Math.max(0, b.hp - b.max * k * g.rng.range(0.5, 1.3)); if (b.hp <= 0) g.unpaint(b); }
}
export { HORDE_AT, hypot };
