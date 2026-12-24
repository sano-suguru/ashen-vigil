// 道中の小さな地下：墓所・酒蔵・洞窟・廃坑。部屋の並びは区画の種で変わり、奥の櫃に決まった良い物が一つある。
import { type SiteDef, type Build, B_HIGH, B_SWAMP, G_PAVE, G_RUIN, G_ROCK, G_GRAVE, G_SWAMP } from '../site';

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
    ...shape, id: o.id, name: o.name, land: o.land, level: o.level, biome: wet ? B_SWAMP : B_HIGH, barrier: 'cliff', indoor: true, dark: 0.92, road: stone ? G_PAVE : G_ROCK,
    exits: [{ at: 'in', to: o.land, label: '外へ出る', look: 'stair' }],
    ground(b) { for (const id of ['a', 'b', 'c', 'd', 'e']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.9, stone ? (o.look === 'cellar' ? G_RUIN : G_GRAVE) : wet ? G_SWAMP : G_ROCK); } },
    build(b) {
      const i0 = b.stage('in'); b.brazier(i0.x + 50, i0.y - 30, 150);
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
export function furnish(b: Build, id: string, look: SmallLook): void {
  const s = b.stage(id), { rng } = b;
  if (look === 'tomb' || look === 'crypt') {
    b.ring(id, 'tomb', () => rng.int(0, 7), 5, 0.66); b.ring(id, 'colonnade', () => rng.int(0, 1), 3, 0.88);
    if (rng.chance(0.6)) b.put('ossuary', 0, s.x + s.r * 0.5, s.y - s.r * 0.5, 0);
    b.relic('candles', s.x - s.r * 0.4, s.y + s.r * 0.3); b.light(s.x - s.r * 0.4, s.y + s.r * 0.3, 130, 8, [1, 0.72, 0.42], { k: 0.9 });
  } else if (look === 'cellar') {
    b.ring(id, 'crate', () => rng.int(0, 1), 9, 0.72, false); b.pots(id, 8); b.brazier(s.x + s.r * 0.45, s.y - s.r * 0.35, 150);
  } else {
    b.ring(id, look === 'mine' ? 'rubble' : 'boulder', () => rng.int(0, look === 'mine' ? 1 : 2), 6, 0.72, false);
    if (look === 'mine') { b.put('handcart', 0, s.x + s.r * 0.4, s.y + s.r * 0.2, rng.range(0, 6)); b.brazier(s.x - s.r * 0.4, s.y - s.r * 0.3, 150); } else { b.relic('blackwater', s.x, s.y); b.light(s.x + s.r * 0.3, s.y - s.r * 0.4, 150, 10, [0.45, 0.75, 0.8], { k: 0.7, fire: false, pulse: true, flicker: 0 }); }
    b.pots(id, 3);
  }
}
