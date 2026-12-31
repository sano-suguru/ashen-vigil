// 小さな地下。奥の間を目指す理由も、先に引き返す理由も、場所に応じて変わる。
import { type SiteDef, type Build, B_HIGH, B_SWAMP, G_PAVE, G_ROCK } from '../site';
import type { LandKind } from '../../land';
import { dig, lining, threshold } from '../land/threshold';
import { FIELDSET } from '../../land/fieldset';
import { MARSHSET } from '../../land/marshset';
import { HIGHSET } from '../../land/highset';
import { cut, Scene } from '../paths/plan';
import { VAULTS } from '../paths/vaults';

export type SmallLook = 'tomb' | 'cellar' | 'cave' | 'mine' | 'crypt';
interface Small {
  id: string; name: string; land: string; level: number; look: SmallLook;
  foes: readonly (readonly string[])[]; last: readonly string[]; note: string;
}
export function smallSite(o: Small): SiteDef {
  const plan = VAULTS[o.id], floor = lining(o.id), stages: SiteDef['stages'] = {};
  for (const [k, [x, y, r]] of Object.entries(plan.rooms)) stages[k] = [x, y, r];
  return {
    notes: [o.note], id: o.id, name: o.name, land: o.land, level: o.level, stages, links: plan.links,
    biome: o.look === 'cave' ? B_SWAMP : B_HIGH, barrier: 'cliff', indoor: true, dark: plan.dark ?? 0.84, ...floor,
    road: floor.floor ?? (o.look === 'cave' || o.look === 'mine' ? G_ROCK : G_PAVE),
    dig: (b, id) => id === 'in' ? dig(b, o.id, 'in', 'a') : cut(b, plan, id),
    exits: [{ at: 'in', to: o.land, label: '外へ出る', look: 'stair' }],
    build(b) {
      threshold(b, o.id, 'in', 'a');
      for (const id of Object.keys(stages)) if (id !== 'in') b.empty(id);
      const scene = new Scene(b, o);
      plan.set(scene);
      for (const [id, i, rank] of plan.bands) b.pack(id, o.foes[i], { k0: 0.06, k1: 0.63, rank });
      b.pack(plan.holder ?? 'e', o.last, { rank: 2, r: 71, wake: plan.wake });
      for (const [place, tier, when, id] of plan.coffers) scene.coffer(place, tier, when, id);
      scene.note(plan.notes[0], o.note);
    },
  };
}
/**
 * 地下の部屋の柱と、死者や蓄えの納め方。掘った者が違うので、土地ごとに変える。聖都は白い石の柱と棺のまま。
 * pillar は縁に立つ支え、goods は部屋ごとに一つか二つ据える大きな物。
 */
type Own = { kind: LandKind; pillar: number; goods: readonly number[] };
const F = FIELDSET, M = MARSHSET, H = HIGHSET;
const OWN: Readonly<Record<string, Readonly<Record<SmallLook, Own>>>> = {
  field: {
    tomb: { kind: 'fieldset', pillar: F.orthostat, goods: [F.slabtomb, F.skullcrates, F.slabtomb] }, crypt: { kind: 'fieldset', pillar: F.orthostat, goods: [F.slabtomb, F.shields, F.skullcrates] },
    cellar: { kind: 'fieldset', pillar: F.tun, goods: [F.tun, F.manger, F.skullcrates] }, cave: { kind: 'fieldset', pillar: F.orthostat, goods: [F.gabions, F.skullcrates] }, mine: { kind: 'fieldset', pillar: F.orthostat, goods: [F.gabions, F.skullcrates] },
  },
  marsh: {
    tomb: { kind: 'marshset', pillar: M.rootpillar, goods: [M.boatcoffin, M.waxstump] }, crypt: { kind: 'marshset', pillar: M.rootpillar, goods: [M.boatcoffin, M.waxstump, M.boatcoffin] },
    cellar: { kind: 'marshset', pillar: M.rootpillar, goods: [M.saltcasks, M.eelpots, M.saltcasks] }, cave: { kind: 'marshset', pillar: M.stiltroot, goods: [M.mushlog, M.rootpillar] }, mine: { kind: 'marshset', pillar: M.rootpillar, goods: [M.mushlog, M.saltcasks] },
  },
  high: {
    tomb: { kind: 'highset', pillar: H.slabpillar, goods: [H.urnsteps, H.statue] }, crypt: { kind: 'highset', pillar: H.slabpillar, goods: [H.urnsteps, H.armillary] },
    cellar: { kind: 'highset', pillar: H.slabpillar, goods: [H.lyejars, H.urnsteps] }, cave: { kind: 'highset', pillar: H.slabpillar, goods: [H.giantbone, H.ramskulls] }, mine: { kind: 'highset', pillar: H.pitframe, goods: [H.oretub, H.pitprops] },
  },
};
/** 部屋から出る道の向き。柱も棺も、口の前には立てない。 */
const doors = (b: Build, id: string): number[] => [...b.links.keys()].flatMap((k) => { const [p, q] = k.split('>'); return p === id ? [b.dir(id, q)] : q === id ? [b.dir(id, p)] : []; });

/** 支えを縁に三本、大きな物をその間に据える。 */
function own(b: Build, id: string, o: Own): void {
  const s = b.stage(id), { rng } = b, gaps = doors(b, id), n = s.r > 190 ? 4 : 3;
  b.ring(id, o.kind, o.pillar, n, 0.84, true, gaps);
  const first = rng.int(0, o.goods.length - 1);
  for (let i = 0, k = 0; i < 14 && k < (s.r > 190 ? 2 : 1); i++) {
    const a = rng.range(0, 6.283), p = { x: s.x + Math.cos(a) * s.r * 0.7, y: s.y + Math.sin(a) * s.r * 0.7 };
    if (gaps.some((q) => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q))) < 0.45) || !b.z.fits(p.x, p.y, 34)) continue;
    b.face(o.kind, o.goods[(first + k++) % o.goods.length], p, a + Math.PI);
  }
}
export function furnish(b: Build, id: string, look: SmallLook): void {
  const s = b.stage(id), { rng } = b, mine = OWN[b.land ?? '']?.[look];
  if (mine) own(b, id, mine);
  if (look === 'tomb' || look === 'crypt') {
    if (!mine) { b.ring(id, 'tomb', () => rng.int(0, 7), 5, 0.66); b.ring(id, 'colonnade', () => rng.int(0, 1), 3, 0.88); }
    if (!mine && rng.chance(0.6)) b.put('ossuary', 0, s.x + s.r * 0.5, s.y - s.r * 0.5, 0);
    b.relic('candles', s.x - s.r * 0.4, s.y + s.r * 0.3); b.light(s.x - s.r * 0.4, s.y + s.r * 0.3, 130, 8, [1, 0.72, 0.42], { k: 0.9 });
  } else if (look === 'cellar') {
    b.ring(id, 'crate', () => rng.int(0, 1), mine ? 4 : 9, 0.72, false); b.pots(id, 8); b.brazier(s.x + s.r * 0.45, s.y - s.r * 0.35, 150);
  } else {
    b.ring(id, look === 'mine' ? 'rubble' : 'boulder', () => rng.int(0, look === 'mine' ? 1 : 2), mine ? 4 : 6, 0.72, false);
    if (look === 'mine') { b.put('handcart', 0, s.x + s.r * 0.4, s.y + s.r * 0.2, rng.range(0, 6)); b.brazier(s.x - s.r * 0.4, s.y - s.r * 0.3, 150); } else { b.relic('blackwater', s.x, s.y); b.light(s.x + s.r * 0.3, s.y - s.r * 0.4, 150, 10, [0.45, 0.75, 0.8], { k: 0.7, fire: false, pulse: true, flicker: 0 }); }
    b.pots(id, 3);
  }
}
