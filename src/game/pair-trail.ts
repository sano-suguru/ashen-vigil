import type { Game } from './game';
import { announced, hordeKind } from './hordes';
import { openHunts } from './hunting';
import type { Wish } from './leads';
import { WORLD } from './places';
import { compatible, VIRTUES } from './properties';
import { GIFTS, REGIONAL, TROPHY, giftsOf, spoils, spoilsOfRaid } from './rewards';

type Target =
  | { via: 'hunt'; name: string; place: string }
  | { via: 'passing' }
  | { via: 'raid'; name: string }
  | { via: 'track'; kind: string };

export type PairTrail =
  | { via: 'land'; zone: string }
  | (Target & { zone: string; prize: string; local: string; both?: true });

/**
 * 一つの品で二つを狙う。相手の候補に両方あっても、確約されるのはどれか一つ。
 * もう一枠を引く土地と重なる所を探す。受けていない頼みや、まだ知らない敵は明かさない。
 */
export function pairTrail(g: Game, w: Wish): PairTrail | undefined {
  const { id, pair, family } = w;
  if (!pair || !compatible(id, [pair])) return;
  const a = VIRTUES[id], b = VIRTUES[pair];
  if (!a || !b || !a.kinds.some(k => b.kinds.includes(k) && (!w.slot || w.slot === k))) return;
  if (family && [a, b].some(v => !v.kinds.includes('weapon') || v.weapon && !v.weapon.includes(family))) return;
  let alternate: PairTrail | undefined;
  function joint(zone: string, find: readonly string[], target: Target): PairTrail | undefined {
    const local = giftsOf(zone);
    if (find.includes(id) && local.includes(b.id)) return { ...target, zone, prize: id, local: b.id };
    if (find.includes(b.id) && local.includes(id)) return { ...target, zone, prize: b.id, local: id };
    // 候補の両方を運ぶ相手でも、一品にそろう率は土地の後押しがある時と違う。
    if (find.includes(id) && find.includes(b.id)) {
      alternate ??= { ...target, zone, prize: id, local: b.id, both: true };
    }
  }

  // いま逃せば移ってしまう一団、知らせの来た大群、引き受けた頼みの順。
  if (g.sighting) {
    const q = joint(g.zone.id, g.sighting.group.find, { via: 'passing' });
    if (q) return q;
  }
  const plan = announced(g);
  if (plan) {
    const raid = hordeKind(plan.kind);
    const q = joint('home', spoilsOfRaid(raid), { via: 'raid', name: raid.name });
    if (q) return q;
  }
  for (const hunt of openHunts(g)) {
    const q = joint(hunt.land, hunt.find, { via: 'hunt', name: hunt.name, place: hunt.place });
    if (q) return q;
  }

  // 過去に戦った地点は、今もそこにいるという予告にしない。
  let past: PairTrail | undefined;
  for (const [kind, zone] of Object.entries(g.tracks)) {
    if (!WORLD[zone] || !g.flags['seen:' + zone] || g.flags['slain:' + kind]) continue;
    const find = TROPHY[kind] ?? GIFTS[kind] ?? spoils[kind];
    if (!find) continue;
    const q = joint(zone, find, { via: 'track', kind });
    if (q && zone === g.zone.id) return q;
    past ??= q;
  }
  if (past) return past;
  for (const [zone, list] of Object.entries(REGIONAL)) {
    if (list.includes(id) && list.includes(pair)) return { via: 'land', zone };
  }
  return alternate;
}
