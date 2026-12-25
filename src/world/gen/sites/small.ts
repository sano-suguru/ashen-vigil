// 道中の小さな地下：墓所・酒蔵・洞窟・廃坑。部屋の並びは区画の種で変わり、奥の櫃に決まった良い物が一つある。
import { type SiteDef, type Build, B_HIGH, B_SWAMP, G_PAVE, G_RUIN, G_ROCK, G_GRAVE, G_SWAMP } from '../site';
import type { LandKind } from '../../land';
import { dig, lining, threshold } from '../land/threshold';
import { FIELDSET } from '../../land/fieldset';
import { MARSHSET } from '../../land/marshset';
import { HIGHSET } from '../../land/highset';

export type SmallLook = 'tomb' | 'cellar' | 'cave' | 'mine' | 'crypt';
interface Small { id: string; name: string; land: string; level: number; look: SmallLook; foes: readonly (readonly string[])[]; last: readonly string[]; note?: string; keep?: readonly [string, string] }
/** 三つの並び：一筆書き・輪・枝分かれ。名前から決まり、反転と縁の揺れが種で変わる。 */
const SHAPES: readonly Pick<SiteDef, 'stages' | 'links'>[] = [
  { stages: { in: [1240, 2700, 110], a: [1560, 2420, 160], b: [1980, 2560, 140, 1.3], c: [2380, 2240, 180], d: [2120, 1820, 130], e: [2620, 1640, 220] }, links: [['in', 'a', 34], ['a', 'b', 32], ['b', 'c', 32], ['c', 'd', 30], ['d', 'e', 34], ['c', 'e', 26]] },
  { stages: { in: [2048, 2860, 110], a: [2048, 2460, 170], b: [1560, 2180, 150], c: [2540, 2160, 150], d: [1700, 1680, 150], e: [2160, 1420, 220] }, links: [['in', 'a', 36], ['a', 'b', 32], ['a', 'c', 32], ['b', 'd', 30], ['d', 'e', 34], ['c', 'e', 32]] },
  { stages: { in: [2900, 2500, 110], a: [2480, 2360, 180, 1.2], b: [2380, 2840, 140], c: [1980, 2080, 150], d: [2320, 1700, 140], e: [1500, 1760, 230] }, links: [['in', 'a', 34], ['a', 'b', 28], ['a', 'c', 34], ['c', 'd', 28], ['c', 'e', 36]] },
];
export function smallSite(o: Small): SiteDef {
  const stone = o.look === 'tomb' || o.look === 'crypt' || o.look === 'cellar', wet = o.look === 'cave', shape = SHAPES[[...o.id].reduce((n, c) => n + c.charCodeAt(0), 0) % SHAPES.length];
  return {
    // 下りてすぐの間に、何の地下かが分かる物を据えられる広さを取る。
    ...shape, stages: { ...shape.stages, in: [shape.stages.in[0], shape.stages.in[1], 150] }, id: o.id, name: o.name, land: o.land, level: o.level, biome: wet ? B_SWAMP : B_HIGH, barrier: 'cliff', indoor: true, dark: 0.92, ...lining(o.id), road: lining(o.id).floor ?? (stone ? G_PAVE : G_ROCK),
    dig: (b, id) => id === 'in' && dig(b, o.id, 'in', 'a'),
    exits: [{ at: 'in', to: o.land, label: '外へ出る', look: 'stair' }],
    ground(b) { for (const id of ['a', 'b', 'c', 'd', 'e']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.5, stone ? (o.look === 'cellar' ? G_RUIN : G_GRAVE) : wet ? G_SWAMP : G_ROCK); } },
    build(b) {
      threshold(b, o.id, 'in', 'a');
      ['a', 'b', 'c', 'd'].forEach((id, i) => { furnish(b, id, o.look); b.pack(id, o.foes[i % o.foes.length], { k0: 0.1, k1: 0.7, ...(i === 2 ? { rank: 1 } : {}) }); });
      b.chest('b', 1); b.chest('d', 1);
      const e = b.stage('e'); furnish(b, 'e', o.look); b.empty('e', 0.6);
      b.pack({ x: e.x, y: e.y + 20 }, o.last, { rank: 2, r: 70 });
      b.chest({ x: e.x, y: e.y - e.r * 0.62 }, 3);
      if (o.note) b.note({ x: e.x + 60, y: e.y - e.r * 0.5 }, o.note, stone ? ['gravestone', 3, 0] : ['relic', 0, 0]);
      if (o.keep) b.spot('keep', { x: e.x - 64, y: e.y - e.r * 0.45 }, '拾う', { id: o.keep[0], data: o.keep[0], look: ['relic', +o.keep[1], 0] });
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
