// 戻った群れの顔ぶれ。仕掛けに結び付いた敵や、踏み跡を残す旅の一団は別に決める。
import { Rng } from '../core/rng';
import { B_FOREST } from '../world/terrain';
import type { Pack, Zone } from '../world/zone';
import { FOES } from './foes';
import { foothold, GIANTS } from './giants';

export const REPOP_DAYS = 5;

type Company = readonly (readonly string[])[];
const LEVY: Company = [
  ['archer'], ['pavise'], ['dog', 'dog'], ['archer', 'archer'], ['banner', 'skeleton'], ['archer', 'skeleton'], ['deadknight'], ['dog', 'archer'],
];
const GLEANERS: Company = [
  ['gleaner'], ['rat', 'rat'], ['dog'], ['dog', 'rat'], ['gleaner', 'zombie'], ['gleaner', 'rat'], ['zombie'],
];
const GIBBET: Company = [
  ['hanged'], ['zombie', 'hanged'], ['rat', 'rat'], ['hanged', 'rat'], ['skeleton'], ['zombie'],
];
const REEDS: Company = [
  ['leech', 'leech'], ['stilt'], ['worm'], ['boglight', 'leech'], ['bloated'], ['stilt', 'leech'], ['zombie', 'leech'],
];
const COPSE: Company = [
  ['dog', 'dog'], ['dog'], ['hanged'], ['hanged', 'dog'], ['crow', 'crow'], ['boglight', 'crow'], ['worm'],
];
const DROWNED: Company = [
  ['wraith'], ['boglight'], ['zombie'], ['hanged', 'wraith'], ['boglight', 'hanged'], ['wraith', 'zombie'],
];
const WINCH: Company = [
  ['beetle'], ['beetle', 'beetle'], ['climber'], ['archer', 'beetle'], ['skeleton'], ['climber', 'beetle'], ['archer'],
];
const FORGE: Company = [
  ['coal'], ['coal', 'beetle'], ['zombie'], ['coal', 'zombie'], ['beetle', 'beetle'], ['climber'], ['armor'],
];
const WATCH: Company = [
  ['archer'], ['wraith'], ['wraith', 'archer'], ['archer', 'skeleton'], ['skeleton'], ['banner', 'skeleton'], ['climber'],
];
const CHOIR: Company = [
  ['hand', 'hand'], ['wraith'], ['hand'], ['organ'], ['wraith', 'hand'], ['penitent'], ['penitent', 'hand'],
];
const ESCORT: Company = [
  ['skeleton'], ['deadknight'], ['penitent'], ['wraith'], ['skeleton', 'hand'], ['hand', 'hand'], ['armor'],
];

const has = (p: Pack, ...kinds: string[]) => kinds.some(k => p.foes.includes(k));

/** どこへ通じる道か、何が棲むか。例えば同じ地方でも、罠師の森に沼蛭、星見の塔に火掻きは連れて行かない。 */
function neighbors(z: Zone, p: Pack, region: string): Company {
  if (region === 'field') {
    const army = has(p, 'pavise', 'skeleton', 'archer', 'banner', 'deadknight', 'horse', 'cart');
    const rope = has(p, 'hanged') || z.id.startsWith('gallows') || z.id === 'barrows' || z.id === 'bonepit';
    const mates = rope ? GIBBET : army ? LEVY : GLEANERS;
    if (z.indoor) return z.id === 'cellars' ? [...mates, ['hanged'], ['hanged', 'rat']] : mates;
    if (has(p, 'horse')) return [...mates, ['crow'], ['crow', 'crow'], ['dog'], ['rat', 'rat']];
    if (army) return [...mates, ['crow', 'crow'], ['dog'], ['rat', 'dog']];
    return [...mates, ['crow'], ['crow', 'crow'], ['crow', 'gleaner']];
  }
  if (region === 'marsh') {
    if (z.id === 'wolfden') return [['dog'], ['dog', 'dog'], ['worm'], ['worm', 'dog'], ['leech', 'leech'], ['leech', 'worm']];
    if (has(p, 'tree') && z.indoor) return [...DROWNED, ['worm'], ['leech', 'leech']];
    if (has(p, 'dog', 'werewolf', 'tree') || ['snarewood', 'charcoaltown', 'watchpost'].includes(z.id))
      return has(p, 'werewolf') ? [...COPSE, ['dog', 'dog', 'dog'], ['worm', 'hanged']] : COPSE;
    if (has(p, 'stilt', 'leech', 'bloated', 'eel', 'worm')) return [...REEDS, ['hanged'], ['boglight']];
    if (!z.indoor && z.terrain.biomeAt(p.x, p.y) === B_FOREST) return [...COPSE, ['wraith']];
    if (has(p, 'bell', 'wraith', 'banner')) return [...DROWNED, ['leech', 'leech']];
    return [...REEDS, ...DROWNED];
  }
  if (region === 'high') {
    const watch = z.id === 'tower' || z.id === 'towermid' || z.id === 'windgraves';
    const forge = has(p, 'coal', 'zombie') || ['kilnunder', 'foundry', 'ovenhouse', 'oldmine', 'manormid'].includes(z.id);
    const mates = watch ? WATCH : forge ? FORGE : has(p, 'wraith', 'armor', 'banner') ? WATCH : WINCH;
    if (z.indoor || forge) return mates;
    return [...mates, ['kite'], ['kite', 'archer'], ['kite', 'kite']];
  }
  if (z.id === 'cistern') return [['boglight'], ['worm'], ['leech', 'leech'], ['wraith'], ['hand', 'leech']];
  if (has(p, 'bell', 'hand', 'organ', 'wraith')) return [...CHOIR, ['deadknight']];
  return [...ESCORT, ['zombie'], ['hand', 'wraith']];
}

const RETAIN = new Set(['deadknight', 'horse', 'cart', 'tree', 'eel', 'werewolf', 'bell', 'organ', 'pavise', 'banner', 'penitent']);
const weight = (foes: readonly string[]) => foes.reduce((v, k) => v + FOES[k].hp, 0);

/** 先頭を残して、元の群れの半数までを土地の隣人と入れ替える。 */
export function reinforcements(z: Zone, p: Pack, i: number, region: string, day: number, depth: number): readonly string[] {
  const residents = p.foes, n = residents.length;
  const rng = new Rng(z.seed ^ Math.imul(i + 1, 0x51df9b47));
  const options: string[][] = [];
  const seen = new Set<string>();
  const hp = weight(residents);
  for (const friends of neighbors(z, p, region)) {
    // 一人は異なる戦い方の者が入る。強い支援役の増殖と、小さな群れが一気に膨らむのを避ける。
    if (friends.every(k => residents.includes(k)) || friends.some(k => RETAIN.has(k) && residents.includes(k))) continue;
    let keep = residents.slice();
    const added = weight(friends);
    for (let j = n - 1; j > 0 && keep.length > Math.ceil(n / 2); j--) {
      if (keep[j] === 'werewolf' || RETAIN.has(keep[j]) && residents.indexOf(keep[j]) === j) continue;
      if (keep.length + friends.length <= n && weight(keep) + added <= hp * 1.15) break;
      keep.splice(j, 1);
    }
    // 重装の隣に犬を置く時など、後列を落とすと軽くなりすぎる場合は一体だけ足す。
    if (weight(keep) + added < hp * 0.74 && friends.length === 1) keep = residents.slice();
    const group = [...keep, ...friends], total = weight(group);
    if (group.length > n + 1 || total < hp * 0.74 || total > hp + Math.max(28, hp * 0.31)) continue;
    // 同じ顔ぶれで並びが違うだけなら、一巡する前に繰り返さない。
    const key = [...group].sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(group);
  }
  if (!options.length) return residents;
  // 掃討日が同じ間は出入り・読込で変えない。深い夜を進めた時は一巡するまで別の援軍にする。
  // 掃討からちょうど五日でまた狩った場合にも一組進む。
  const offset = day % REPOP_DAYS + Math.floor(day / REPOP_DAYS);
  return rng.shuffle(options)[(depth + offset) % options.length];
}

// 巨体が次に渡り歩く街道。狭い寄り道や地下へ抽選で足すことはない。
const ROAD: Record<string, string> = {
  field: 'harrow', gallows: 'harrow', fort: 'harrow', swords: 'harrow', bridge: 'harrow',
  marsh: 'keel', abbey: 'keel', inn: 'keel', tree: 'keel', chapel: 'keel',
  high: 'kiln', quarry: 'kiln', valley: 'kiln', manor: 'kiln',
  city: 'shrinebearer',
};

function room(z: Zone, p: Pack, kind: string): boolean {
  if (p.guard || p.name || p.wake || p.boss || p.rank || p.foes.some(k => GIANTS[k]) ||
      has(p, 'tree', 'horse', 'cart', 'eel', 'werewolf', 'bell', 'organ')) return false;
  const near = (q: { x: number; y: number }, reach: number) => Math.hypot(q.x - p.x, q.y - p.y) < reach + p.r;
  const post = z.marks.get('post');
  if (z.portals.some(q => near(q, 330)) || post && near(post, 420) ||
      z.packs.some(q => p !== q && near(q, q.boss || q.foes.some(k => GIANTS[k]) ? 560 : 205 + q.r))) return false;
  if (!foothold(z, kind, p.x, p.y)) return false;
  // ちょうど立てる岩の隙間では向き直るだけになる。16方向のうち4方向は二歩先まで通れること。
  const ahead = Math.max(128, GIANTS[kind].step * 2);
  let ways = 0;
  for (let i = 0; i < 16; i++) {
    const dx = Math.cos(i * Math.PI / 8), dy = Math.sin(i * Math.PI / 8);
    let d = 8;
    while (d <= ahead && foothold(z, kind, p.x + dx * d, p.y + dy * d)) d += 8;
    if (d > ahead && ++ways >= 4) return true;
  }
  return false;
}

/** 夜ごとに街道を一か所だけ通る。ほかの群れの討伐日や、今いる敵の数に依存させない。 */
export function crossing(z: Zone, i: number, depth: number, day: number): string | undefined {
  const kind = ROAD[z.id];
  if (!kind || z.indoor || !z.packs[i]) return;
  // 何度も掃討した土地でも毎回現れるわけではない。門をくぐり直しても変わらない。
  const visit = new Rng(z.seed + day * 101 + depth * 269);
  if (!visit.chance(0.42)) return;
  if (!room(z, z.packs[i], kind)) return;
  // 前哨が陥落して臨時の番が増えても順位は動かさない。
  const seed = z.seed ^ Math.imul(1 + depth, 0x2aff718f);
  const order = (j: number) => new Rng(seed + Math.imul(j, 0x6372b5cb)).next();
  const score = order(i);
  for (let j = 0; j < z.packs.length; j++) {
    if (j === i) continue;
    const q = order(j);
    if ((q < score || q === score && j < i) && room(z, z.packs[j], kind)) return;
  }
  return kind;
}
