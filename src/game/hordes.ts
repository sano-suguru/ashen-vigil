// 大群。毎回違う性格を持ち、前の日に見張りが兆しを告げる。どの守り方にも効かない相手がいる（設計書「拠点と大群」）。
import type { Game } from './game';
import type { Foe } from './types';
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
  mix: readonly (readonly [string, number])[];
  /** 数の倍率。 */
  n: number;
  /** 一度に来る道の数。 */
  roads: number;
  from: number;
  rank?: number;
}
export const HORDES: readonly HordeKind[] = [
  { id: 'herd', name: '帰り道の群れ', sign: '道の先で、砂埃が立っている。足並みは揃っていない。', hint: '数で押してくる。杭の床と油火が効く。', mix: [['zombie', 6], ['skeleton', 2]], n: 1.25, roads: 2, from: 1 },
  { id: 'dogs', name: '痩せた獣の群れ', sign: '犬の声だ。柵の高さを、あいつらは気にしない。', hint: '柵も石壁も跳び越える。灯のそばに弩と罠を。', mix: [['dog', 7], ['zombie', 2], ['horse', 0.7]], n: 1.15, roads: 3, from: 1 },
  { id: 'breakers', name: '荷車の列', sign: '車輪の音がする。荷は積んでいない。', hint: '壁を次々に壊す。壁に頼らず、弩で数を減らす。', mix: [['cart', 1.3], ['zombie', 5], ['deadknight', 1]], n: 0.85, roads: 1, from: 4 },
  { id: 'archers', name: '遅れて来た弓兵', sign: '列を組んだまま死んだ連中だ。止まる場所を選んでいる。', hint: '壁の外から射てくる。こちらから出て崩す。', mix: [['archer', 4], ['skeleton', 3], ['banner', 1]], n: 0.95, roads: 2, from: 3 },
  { id: 'wraiths', name: '名を呼ぶ者たち', sign: '風もないのに、門の札が揺れた。', hint: '壁をすり抜け、刃も通りにくい。聖灯と、聖の一打を。', mix: [['wraith', 5], ['zombie', 2]], n: 0.9, roads: 3, from: 6 },
  { id: 'plague', name: '腹の膨れた列', sign: '風下が臭う。腹が鳴っているのは、生きているからじゃない。', hint: '倒すと爆ぜて穢れを残す。壁の近くで倒さない。', mix: [['bloated', 3], ['zombie', 4], ['crow', 2]], n: 0.95, roads: 2, from: 7 },
  { id: 'crows', name: '黒い空', sign: '今日は鳥がいない。みんな、どこかに集まっている。', hint: '空から来る。罠は踏まれない。弩と弓、広い技を。', mix: [['crow', 7], ['hanged', 2], ['archer', 1]], n: 1.25, roads: 3, from: 5 },
  { id: 'under', name: '静かな夜', sign: '……何も見えない。何も聞こえない。そっちの方が嫌だ。', hint: '地の下から、壁の内に出る。灯のそばを離れない。', mix: [['worm', 2.4], ['beetle', 4], ['zombie', 2]], n: 0.85, roads: 3, from: 10 },
  { id: 'march', name: '崩れない隊列', sign: '太鼓だ。叩いている者がいる。', hint: '旗持ちが全体を速め、強める。先に旗を折る。', mix: [['deadknight', 2.4], ['banner', 1], ['skeleton', 4], ['archer', 2]], n: 0.85, roads: 1, from: 9, rank: 1 },
  { id: 'hunt', name: '月の獣', sign: '群れの足跡が、人の足跡から始まっている。', hint: '速く、壁を越え、主人公を直に狙う。', mix: [['werewolf', 1.2], ['dog', 5]], n: 0.8, roads: 2, from: 14 },
  { id: 'iron', name: '歩く空き殻', sign: '鎧の音だけがする。中身の足音がない。', hint: '硬く、壁を壊す。打の一打と、崩す技が通る。', mix: [['armor', 2.4], ['beetle', 3], ['wraith', 1]], n: 0.75, roads: 2, from: 17 },
];
export const hordeKind = (id: string): HordeKind => HORDES.find((h) => h.id === id)!;

export interface Horde {
  kind: string;
  level: number;
  /** 出てくる途中の者と、もう一度起き上がる者の数（これが残る間は終わらない）。 */
  coming: number;
  /** 灯（守る物）の所と、残り。 */
  x: number;
  y: number;
  r: number;
  hp: number;
  max: number;
  t: number;
  wave: number;
  left: string[];
  spawnT: number;
  roads: number[];
  /** 率いる主（宿した穢れの報い、または土地の節目）。 */
  lead: string | null;
  led: boolean;
  /** 最後の波が出てからの秒。 */
  last: number;
  total: number;
  /** 主人公がいない間の襲撃（計算だけで決まる）。 */
}
export interface HordePlan { day: number; kind: string; roads: number[]; lead: string | null; big: boolean }

/** 次の大群を決める。同じ性格を続けない。 */
export function planHorde(g: Game, day: number): HordePlan {
  const lv = hordeLevel(g), pool = HORDES.filter((h) => h.from <= lv && !g.recentHordes.includes(h.id)), k = g.rng.pick(pool.length ? pool : HORDES.filter((h) => h.from <= lv));
  const roads = g.rng.shuffle([0, 1, 2]).slice(0, k.roads);
  const big = g.lordDown() > g.landsWon;
  // 宿した主は、時々大群を率いて戻ってくる（弔えば来ない）。
  const bound = Object.keys(g.flags).filter((f) => f.startsWith('bound:')).map((f) => f.slice(6)).filter((b) => b !== 'root');
  const lead = bound.length && (big || g.rng.chance(0.35)) ? g.rng.pick(bound) : null;
  return { day, kind: k.id, roads, lead, big };
}
export const hordeLevel = (g: Game): number => Math.max(1, Math.min(g.level, g.landLevel()));

export function startHorde(g: Game, plan: HordePlan): Horde {
  const kind = hordeKind(plan.kind), level = hordeLevel(g), lamp = g.zone.mark('lamp');
  const count = Math.round((40 + Math.min(56, level * 3)) * kind.n * (plan.big ? 1.25 : 1) * (plan.lead ? 0.75 : 1));
  const list: string[] = [];
  let sum = 0;
  for (const [, w] of kind.mix) sum += w;
  for (const [k, w] of kind.mix) for (let i = 0; i < Math.max(1, Math.round((count * w) / sum)); i++) list.push(k);
  g.rng.shuffle(list);
  const max = 900 * (1 + 0.1 * (level - 1));
  return { kind: plan.kind, level, x: lamp.x, y: lamp.y, r: 26, hp: max, max, t: 0, wave: 0, left: list, spawnT: 1.5, roads: plan.roads, lead: plan.lead, led: false, total: list.length, last: 0, coming: 0 };
}

const WAVES = 5;
export function updateHorde(g: Game, dt: number): void {
  const h = g.horde;
  if (!h) return;
  h.t += dt;
  const alive = g.foes.reduce((n, f) => n + (f.horde && f.state !== 'dead' ? 1 : 0), 0);
  if ((h.spawnT -= dt) <= 0 && h.left.length && h.wave < WAVES) {
    // 波は、前の波が減るか、時が経つと来る。最後の波がいちばん大きい。
    const share = [0.14, 0.17, 0.2, 0.22, 1][h.wave], n = Math.ceil(share === 1 ? h.left.length : h.total * share), road = h.roads[h.wave % h.roads.length];
    spawnWave(g, h, h.left.splice(0, n), road);
    if (h.wave === WAVES - 1 && h.lead && !h.led) { h.led = true; const p = roadEnd(g, road), f = makeFoe(g, h.lead, p.x, p.y, h.level, { boss: h.lead }); f.boss = undefined; f.rank = 3; f.horde = true; f.noLoot = true; f.max = f.hp = f.max * 0.45; f.state = 'chase'; f.dmgK *= 0.8; g.foes.push(f); }
    h.wave++;
    h.spawnT = 24;
    g.fx({ k: 'wave', x: h.x, y: h.y, n: h.wave });
  } else if (h.left.length && alive < 5) h.spawnT = Math.min(h.spawnT, 6);
  // 最後の波から長く経つと、どこかに残った者も白む空に焼かれる（一体を探して夜を終えられない、を無くす）。
  if (h.wave >= WAVES || !h.left.length) { h.last += dt; if (h.last > 100) for (const f of g.foes) if (f.horde && f.state !== 'dead') { f.burnT = Math.max(f.burnT, 0.5); f.burn = Math.max(f.burn, f.max * 0.06); } }
  if (!h.left.length && !h.coming && !alive && !g.foes.some((f) => f.horde && f.state !== 'dead')) g.endHorde(true);
  else if (h.hp <= 0) g.endHorde(false);
}
function roadEnd(g: Game, i: number): { x: number; y: number } { return g.zone.mark(`road${i}`); }
function spawnWave(g: Game, h: Horde, list: string[], road: number): void {
  const p = roadEnd(g, road), lamp = { x: h.x, y: h.y }, kind = hordeKind(h.kind);
  h.coming += list.length;
  list.forEach((k, i) => {
    let x: number, y: number;
    if (k === 'worm') { const a = g.rng.range(0, 6.283), d = g.rng.range(120, 230); x = lamp.x + Math.cos(a) * d; y = lamp.y + Math.sin(a) * d; } else { x = p.x + g.rng.range(-70, 70); y = p.y + g.rng.range(-70, 70); }
    const q = g.zone.near(x, y, 6);
    g.after(i * 0.14, () => {
      if (g.horde !== h) return;
      h.coming--;
      const f: Foe = makeFoe(g, k, q.x, q.y, h.level, { horde: true, ...(kind.rank && g.rng.chance(0.18) ? { rank: 1 } : g.rng.chance(0.03 + h.wave * 0.012) ? { rank: 1 } : {}) });
      f.state = 'chase'; f.leash = 1e9;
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
