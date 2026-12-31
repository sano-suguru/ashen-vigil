// 聖堂の灯から仕掛けへ分ける火。敵の攻撃で削れる本体と混同しない。
// 罠を並べても備蓄は増えない。手入れ・寄付・回収といった操作もいらない。
import type { DefenseRecord, Hand } from './hordes';
import type { Game } from './game';
import { BUILDS, fitted } from './builds';
import type { Foe, Hit, Structure } from './types';

export const FIRE_MAX = 48;
export const COST = { spikes: 1, firepot: 3, ballista: 2, tower: 1, holylamp: 1 } as const;
type Support = keyof typeof COST;
export const armed = (b: Structure) => b.hp > 0 && b.kind in COST;

// 固い面は同じ場所に残しても、回した後は別の射線。半回転なら同じ面に戻る。
export function station(b: Pick<Structure, 'kind' | 'x' | 'y' | 'rot'>): string {
  const a = BUILDS[b.kind].walls ? (Math.round(b.rot / Math.PI * 1e6) % 1e6 + 1e6) % 1e6
    : b.kind === 'ballista' ? b.rot : 0;
  return `${b.kind}/${b.x}/${b.y}/${a}`;
}
export function postsAtDusk(g: Game, r: DefenseRecord): void {
  // 通り道から外れて一度も働かなかった位置こそ、次の移設の候補になる。
  const p = r.player;
  if (g.family() === 'sword') p.fronts ??= 0;
  if (g.flag('v.reflect')) p.reflected ??= 0;
  if (g.flag('v.bank')) { p.banks ??= 0; p.turned ??= 0; }
  if (g.flag('v.drill')) p.through ??= 0;
  if (g.flag('v.stake')) p.pinned ??= 0;
  if (g.flag('v.wallop')) p.crashes ??= 0;
  for (const b of g.structs) {
    if (b.hp > 0 && BUILDS[b.kind].walls) {
      r.posts[station(b)] ??= { fired: 0, hits: 0, aided: 0 };
    }
    if (!armed(b)) continue;
    r.fired[b.kind] ??= 0;
    const post = r.posts[station(b)] ??= { fired: 0, hits: 0 };
    if (b.kind === 'spikes' || b.kind === 'tower' || fitted(g, b.kind)) post.aided ??= 0;
  }
}

export function countDefense(g: Game, key: Hand): void {
  if (!g.horde || g.horde.lull > 0) return;
  const p = g.horde.record.player;
  p[key] = (p[key] ?? 0) + 1;
}

// 設置後に武器を持ち替えた時や、射出した矢が残っている間も、直撃とその場で割れた破片を分ける。
export function banked(g: Game, wall: Pick<Structure, 'kind' | 'x' | 'y' | 'rot'> | undefined): string | undefined {
  const h = g.horde;
  if (!h || h.lull > 0) return;
  countDefense(g, 'banks');
  if (!wall) return '';
  const key = station(wall);
  const post = h.record.posts[key] ??= { fired: 0, hits: 0, aided: 0 };
  const mark = post.bank ??= { banks: 0, hits: 0, shards: 0, marks: [] };
  mark.banks++;
  return key;
}

// 襲撃中に直す時は、前夜の結果と混ぜない。
export function placement(g: Game, b: Structure) {
  return (g.horde ? g.horde.record : g.lastDefense)?.posts[station(b)];
}

export function afterBank(g: Game, key: string, x: number, y: number, split: boolean): void {
  const h = g.horde;
  if (!h || h.lull > 0) return;
  const mark = h.record.posts[key]?.bank;
  if (!mark) return;
  if (split) mark.shards++; else mark.hits++;
  const same = mark.marks.findIndex(q => (x-q.x)**2 + (y-q.y)**2 < 18*18);
  if (same >= 0) mark.marks.splice(same, 1);
  if (mark.marks.length === 4) mark.marks.shift();
  mark.marks.push({ x: Math.round(x), y: Math.round(y), split });
}

// 射出後に弩を移せても、太矢で押された先で起きたことは元の射線に数える。
export function aid(g: Game, key: string | undefined, count = 1): void {
  const q = g.horde;
  if (!q || q.lull > 0 || !key || !count) return;
  const post = q.record.posts[key] ??= { fired: 0, hits: 0 };
  post.aided = (post.aided ?? 0) + count;
}

export function spend(g: Game, b: Structure): boolean {
  const id = b.kind as Support;
  const q = g.horde;
  if (!q || q.lull > 0) return true;
  if (q.fire < COST[id]) {
    if (!q.warned) { q.warned = true; g.note('守り火が消えかけている。敵に攻撃を当てると戻る。', 'warn'); }
    return false;
  }
  q.fire -= COST[id];
  (q.record.posts[station(b)] ??= { fired: 0, hits: 0 }).fired++;
  q.record.fired[id] = (q.record.fired[id] ?? 0) + 1;
  return true;
}

/** 一息のうちに何本の矢や何人を巻き込んでも、戻るのは一度。火の持続・報復・同じ仕掛けからは戻さない。 */
export function rekindle(g: Game, f: Foe, hit: Hit) {
  const q = g.horde;
  if (!q || !f.horde || q.lull > 0 || g.hero.dead > 0 || hit.quiet || hit.hazard) return;
  if (!hit.supply && (hit.far || !(hit.basic || hit.skill))) return;
  if (!hit.far) f.spotted = 2.6;
  if (hit.supply) {
    if (hit.supply.spent) return;
    hit.supply.spent = true;
  }
  if (q.t < q.nextFire) return;
  if (q.fire < FIRE_MAX) countDefense(g, 'filled');
  q.fire = Math.min(FIRE_MAX, q.fire + 10);
  q.nextFire = q.t + 0.38;
}
