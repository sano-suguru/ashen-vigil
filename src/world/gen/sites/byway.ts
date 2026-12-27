// 道中の寄り道：小さな廃村・陣の跡・墓所・洞・町の一角。奥を開ける仕掛けと、そこにいた者の話が一つずつ違う。
import type { Barrier } from '../carve';
import type { Biome } from '../../terrain';
import { type Build, type SiteDef, B_ASH, B_BATTLE, B_FARM, B_FOREST, B_HIGH, B_SWAMP, G_GRASS, G_GRAVE, G_OLDROAD, G_PAVE, G_ROAD, G_ROCK, G_RUIN, G_SWAMP, G_VILLAGE } from '../site';
import { arena, hasArena } from '../arena';
import { furnish, type SmallLook } from './small';
import { dig, lining, threshold } from '../land/threshold';
import { FIELDSET } from '../../land/fieldset';
import { MARSHSET } from '../../land/marshset';
import { HIGHSET } from '../../land/highset';

/** 奥の間を開ける仕掛け。pulls 三つの楔を抜く／lamps 灯を継ぐ／wards 番の群れを倒す／graves 名のない墓を探す／call 鐘で呼び集めて凌ぐ／order 書き置きの順に印へ触れる／race 三つの火を、消える前にそろえる。 */
export type Trick = 'pulls' | 'lamps' | 'wards' | 'graves' | 'call' | 'order' | 'race';
export type Look = 'hamlet' | 'camp' | 'grove' | 'town' | SmallLook;
export interface Byway {
  id: string; name: string; land: string; at: string; level: number; look: Look; shape: number; trick: Trick;
  /** 部屋ごとの群れ。奥に近い物ほど後ろに書く。 */
  foes: readonly (readonly string[])[];
  /** 奥の主。名を持つ敵と、その供。 */
  owner: string; last: readonly string[];
  /** 奥の階なら、上の場所。owner が主の名（bosses の id）になる。 */
  up?: string;
  note: string; note2?: string;
  /** 奥の階へ下りる途中の階の時：番を倒すと開く、次の階とその口の名。via は、次の階から見た途中の階。 */
  next?: readonly [string, string]; via?: string;
  /** trick が order の時：四つの印の名と、触れる順。順は note の文から読み取れる。 */
  marks?: readonly string[]; order?: readonly number[];
}
/** 並び：太い一本道・二股・輪・渦・長い谷。奥（z）へは必ず一本でつなぐ。 */
const SHAPES: readonly Pick<SiteDef, 'stages' | 'links'>[] = [
  { stages: { in: [900, 2900, 130], a: [1320, 2620, 200], b: [1820, 2840, 180], c: [1700, 2160, 210, 1.15], d: [2320, 2420, 190], e: [2440, 1820, 200], y: [1220, 1880, 150], z: [3060, 1560, 260] }, links: [['in', 'a', 44], ['a', 'b', 40], ['a', 'c', 44], ['b', 'd', 40], ['c', 'd', 40], ['d', 'e', 42], ['c', 'y', 34], ['c', 'e', 40], ['e', 'z', 44]] },
  { stages: { in: [2048, 3220, 130], a: [2048, 2760, 220, 1.2], b: [1360, 2460, 190], c: [2760, 2420, 190], d: [1240, 1820, 190], e: [2860, 1760, 200], y: [3340, 2900, 140], z: [2060, 1230, 270] }, links: [['in', 'a', 46], ['a', 'b', 42], ['a', 'c', 42], ['b', 'd', 40], ['c', 'e', 40], ['c', 'y', 34], ['d', 'e', 40, 0.02], ['d', 'z', 44]] },
  { stages: { in: [3180, 2060, 130], a: [2720, 2060, 210], b: [2380, 2620, 190], c: [2400, 1500, 190], d: [1740, 2780, 180], e: [1760, 1320, 180], y: [2560, 3180, 140], z: [1180, 2040, 270] }, links: [['in', 'a', 46], ['a', 'b', 42], ['a', 'c', 42], ['b', 'd', 40], ['c', 'e', 40], ['b', 'y', 34], ['e', 'z', 44]] },
  { stages: { in: [1200, 1200, 130], a: [1680, 1180, 190], b: [2320, 1240, 200], c: [2740, 1760, 200], d: [2560, 2420, 200], e: [1920, 2620, 190], y: [3200, 1240, 140], z: [1880, 1880, 240] }, links: [['in', 'a', 44], ['a', 'b', 42], ['b', 'c', 42], ['c', 'd', 42], ['d', 'e', 42], ['b', 'y', 34], ['e', 'z', 42]] },
  { stages: { in: [3400, 3000, 130], a: [2960, 2780, 200], b: [2420, 2940, 180], c: [2300, 2380, 210], d: [1700, 2560, 190], e: [1520, 1940, 200], y: [2840, 2120, 150], z: [980, 1500, 260] }, links: [['in', 'a', 44], ['a', 'b', 42], ['b', 'c', 40], ['a', 'c', 40], ['c', 'd', 42], ['c', 'y', 34], ['d', 'e', 42], ['e', 'z', 44]] },
  // 奥の階の並び：大きな輪・二層の枝・折り返す長い道。
  { stages: { in: [2048, 3620, 140], a: [2048, 3120, 230, 1.2], b: [1260, 2960, 200], c: [2860, 2940, 200], d: [780, 2260, 210], e: [3340, 2240, 220], f: [1040, 1500, 210], g: [3020, 1460, 210], h: [2040, 2060, 230], y: [420, 1080, 150], z: [2040, 960, 330] }, links: [['in', 'a', 48], ['a', 'b', 42], ['a', 'c', 42], ['b', 'd', 40], ['c', 'e', 40], ['d', 'f', 40], ['e', 'g', 40], ['f', 'h', 40], ['g', 'h', 40], ['f', 'y', 34], ['h', 'z', 50, 0.02]] },
  { stages: { in: [440, 2040, 140], a: [940, 2040, 220, 1.2], b: [1480, 1420, 200], c: [1500, 2660, 200], d: [2180, 1160, 210], e: [2240, 2900, 210], f: [2100, 2020, 230], g: [2880, 1460, 200], h: [2840, 2520, 200], y: [2240, 480, 150], z: [3560, 2000, 330] }, links: [['in', 'a', 48], ['a', 'b', 42], ['a', 'c', 42], ['b', 'd', 40], ['c', 'e', 40], ['b', 'f', 38], ['c', 'f', 38], ['d', 'g', 40], ['e', 'h', 40], ['f', 'h', 38], ['d', 'y', 34], ['g', 'h', 42, 0.02], ['h', 'z', 50, 0.02]] },
  { stages: { in: [3640, 480, 140], a: [3080, 560, 210], b: [2360, 620, 200], c: [1600, 760, 220], d: [900, 1240, 200], e: [1540, 1760, 220], f: [2320, 1680, 210], g: [3060, 1980, 210], h: [2620, 2700, 220], y: [440, 2020, 150], z: [1660, 3080, 330] }, links: [['in', 'a', 46], ['a', 'b', 42], ['b', 'c', 42], ['c', 'd', 40], ['d', 'e', 40], ['e', 'f', 42], ['f', 'g', 42], ['d', 'y', 34], ['b', 'f', 36], ['g', 'h', 42], ['h', 'z', 50, 0.02]] },
  // 八の字と、真ん中の広間から枝の出る形。同じ所を二度通り、道を覚えるほど近くなる。
  { stages: { in: [2060, 3700, 140], a: [2060, 3180, 220, 1.2], b: [1260, 2880, 200], c: [2060, 2500, 240], d: [1180, 2040, 200], e: [2900, 2860, 200], f: [2960, 1980, 210], g: [1300, 1260, 210], h: [2800, 1180, 210], y: [3560, 2440, 150], z: [2060, 700, 330] }, links: [['in', 'a', 48], ['a', 'b', 40], ['a', 'e', 40], ['b', 'c', 40], ['e', 'c', 40], ['c', 'd', 40], ['c', 'f', 40], ['f', 'y', 34], ['d', 'g', 40], ['f', 'h', 40], ['g', 'h', 38, 0.02], ['h', 'z', 44]] },
  { stages: { in: [520, 3560, 140], a: [1060, 3080, 210], b: [1140, 2140, 210], c: [2060, 2340, 270, 1.15], d: [3060, 2880, 210], e: [2140, 3300, 200], f: [1480, 1260, 210], g: [3320, 1960, 210], h: [2560, 1300, 210], y: [560, 1460, 150], z: [3380, 720, 330] }, links: [['in', 'a', 46], ['a', 'b', 40], ['a', 'e', 40], ['a', 'c', 44], ['b', 'c', 40], ['e', 'c', 40], ['e', 'd', 40], ['d', 'g', 40], ['c', 'f', 40], ['c', 'g', 40], ['b', 'y', 34], ['f', 'h', 40], ['g', 'h', 38], ['h', 'z', 44]] },
  // 真ん中の広間から輻のように部屋が出る形と、長い一本の回廊に脇部屋の付く形。
  { stages: { in: [2060, 3640, 140], a: [2060, 2980, 210], c: [2060, 2180, 290, 1.1], b: [1080, 2560, 200], d: [3040, 2560, 200], e: [1100, 1620, 200], f: [3020, 1620, 200], y: [420, 2080, 140], g: [3640, 2080, 170], z: [2060, 900, 330] }, links: [['in', 'a', 46], ['a', 'c', 46], ['c', 'b', 40], ['c', 'd', 40], ['c', 'e', 40], ['c', 'f', 40], ['b', 'e', 36], ['b', 'y', 32], ['d', 'g', 34], ['f', 'g', 34], ['c', 'z', 46]] },
  { stages: { in: [420, 700, 140], a: [1060, 760, 200, 1.3], b: [1800, 700, 200, 1.3], y: [1780, 1300, 140], c: [2600, 900, 230], d: [3340, 1340, 200], e: [3360, 2140, 210], f: [2520, 2260, 210, 1.3], g: [2540, 3000, 170], h: [1640, 2280, 210, 1.3], z: [900, 3060, 330] }, links: [['in', 'a', 46], ['a', 'b', 44], ['b', 'y', 32], ['b', 'c', 44], ['c', 'd', 42], ['d', 'e', 42], ['c', 'f', 34], ['e', 'f', 42], ['f', 'g', 34], ['f', 'h', 42], ['h', 'z', 44]] },
];
const OUT: Partial<Record<Look, { biome: Record<string, Biome>; barrier: Record<string, Barrier>; road: number }>> = {
  hamlet: { biome: { field: B_FARM, marsh: B_SWAMP, high: B_ASH }, barrier: { field: 'forest', marsh: 'forest', high: 'thicket' }, road: G_ROAD },
  camp: { biome: { field: B_BATTLE, marsh: B_FOREST, high: B_HIGH }, barrier: { field: 'thicket', marsh: 'forest', high: 'cliff' }, road: G_OLDROAD },
  grove: { biome: { field: B_FOREST, marsh: B_SWAMP, high: B_HIGH }, barrier: { field: 'forest', marsh: 'water', high: 'cliff' }, road: G_OLDROAD },
  town: { biome: { city: B_FARM }, barrier: { city: 'town' }, road: G_PAVE },
};
const ROOMS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function bywaySite(o: Byway): SiteDef {
  const out = OUT[o.look], stone = o.look === 'tomb' || o.look === 'crypt' || o.look === 'cellar', shape = SHAPES[o.shape];
  const rooms = ROOMS.filter((id) => id in shape.stages);
  return {
    // 入ってすぐの間は、名の由来の物を据えられる広さにする。
    ...shape, stages: { ...shape.stages, in: [shape.stages.in[0], shape.stages.in[1], out ? 215 : 160] }, plain: true, id: o.id, name: o.name, land: o.land, level: o.level, biome: out ? out.biome[o.land] : o.look === 'cave' ? B_SWAMP : B_HIGH, barrier: out ? out.barrier[o.land] : 'cliff',
    ...(out ? {} : { indoor: true, dark: 0.92, ...lining(o.id) }), road: out?.road ?? lining(o.id).floor ?? (stone ? G_PAVE : G_ROCK),
    dig: (b, id) => id === 'in' && dig(b, o.id, 'in', 'a'),
    exits: [{ at: 'in', to: o.via ?? o.up ?? o.land, label: o.up ? '上へ戻る' : '外へ出る', look: out ? 'road' : 'stair', arrive: o.at }, ...(o.next ? [{ at: 'z', to: o.next[0], label: o.next[1], look: 'stair' as const, need: `won:${o.id}/guard`, arrive: 'in' }] : [])],
    ground(b) {
      for (const id of [...rooms, 'y', 'z']) {
        const s = b.stage(id);
        b.c.patch(s.x, s.y, s.r * (out || id === 'z' ? 0.85 : 0.5), out ? (o.look === 'hamlet' ? G_VILLAGE : o.look === 'town' ? G_PAVE : o.look === 'camp' ? G_RUIN : G_GRASS) : stone ? (o.look === 'cellar' ? G_RUIN : G_GRAVE) : o.look === 'cave' ? G_SWAMP : G_ROCK, [G_ROAD, G_PAVE, G_OLDROAD]);
      }
    },
    build(b) {
      const z = b.stage('z'); threshold(b, o.id, 'in', 'a');
      const own = !!o.up && !o.next && hasArena(o.owner); // 専用の主の間には、部屋の種類ごとの飾りを混ぜない
      for (const id of [...rooms, 'y', ...(own ? [] : ['z'])]) dressRoom(b, id, o.look);
      rooms.forEach((id, i) => { b.pack(id, o.foes[i % o.foes.length], { k0: 0.15, k1: 0.65, ...(i === 3 || i === 6 ? { rank: 1 } : {}) }); });
      trick(b, o);
      b.chest('y', 2); b.chest('b', 1); b.chest('d', 1); if ('g' in shape.stages) b.chest('g', 2); b.note('c', o.note, stone ? ['gravestone', 3, 0] : ['relic', 0, 0]); if (o.note2) b.note('e', o.note2);
      // 奥へは一本道。
      const [from] = shape.links.find((l) => l[1] === 'z')!; b.shutGate(from, 'z', 'barricade', 0.5, 0, 70);
      b.empty('z', own ? 1 : 0.7); b.pack({ x: z.x, y: z.y }, o.last, o.up && !o.next ? { boss: o.owner, r: 4 } : { rank: 2, r: 80, name: o.owner, ...(o.next ? { guard: `${o.id}/guard` } : {}) });
      const a = b.dir(from, 'z'); b.chest(b.off('z', a + (o.next ? 1.6 : 0), z.r * 0.66), 3);
      if (o.up && !o.next && arena(b, 'z', o.owner, a)) return;
      b.brazier(z.x + Math.cos(a + 0.9) * z.r * 0.7, z.y + Math.sin(a + 0.9) * z.r * 0.7); b.brazier(z.x + Math.cos(a - 0.9) * z.r * 0.7, z.y + Math.sin(a - 0.9) * z.r * 0.7);
    },
  };
}

function trick(b: Build, o: Byway): void {
  const near = (id: string): { x: number; y: number } => b.spotIn(id, 0.1, 0.5, 14);
  switch (o.trick) {
    case 'pulls': (['b', 'd', 'c'] as const).forEach((id, i) => { const p = near(id); b.spot('pull', p, '楔を抜く', { id: `key${i}`, r: 30, look: ['stump', i % 2, 0] }); }); return;
    case 'lamps': (['a', 'b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.spot('light', p, '灯を継ぐ', { id: `key${i}`, r: 32, look: ['brazier', b.def.land === 'city' ? 1 : 0, 0] }); b.pack({ x: p.x + 90, y: p.y }, o.foes[(i + 2) % o.foes.length], { wake: `key${i}` }); }); return;
    case 'wards': (['b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.pack(p, o.foes[(i + 1) % o.foes.length], { rank: 2, guard: `${o.id}/key${i}` }); }); return;
    case 'graves': (['a', 'b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.spot('break', p, '墓を開ける', { id: `key${i}`, r: 30, look: ['gravestone', i % 4, 0] }); b.pack({ x: p.x, y: p.y + 50 }, o.foes[(i + 1) % o.foes.length], { wake: `key${i}` }); }); return;
    case 'order': (['a', 'b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.spot('turn', p, `「${o.marks![i]}」の印に触れる`, { id: `key${i}`, r: 30, look: ['gravestone', (i + 2) % 4, 0] }); }); return;
    case 'race': (['b', 'c', 'd'] as const).forEach((id, i) => { const p = near(id); b.spot('light', p, '火をつける', { id: `key${i}`, r: 32, look: ['brazier', b.def.land === 'city' ? 1 : 0, 0] }); b.pack({ x: p.x - 80, y: p.y + 30 }, o.foes[(i + 2) % o.foes.length], { wake: `key${i}` }); }); return;
    case 'call': { const p = near('e'); b.spot('bell', p, '鐘を鳴らし、待つ', { id: 'key0', r: 34, look: ['noticeboard', 0, 0] }); for (let i = 0; i < 3; i++) for (const s of [0, 1]) b.pack(b.off('e', i * 2 + s * 3.1, 150), o.foes[(i + s) % o.foes.length], { wake: `call${i}` }); }
  }
}

/** 村ごとの家。土地の材料と、その村に起きたことで形が変わる。書いていない村は、農地のふつうの家。 */
const HOMES: Readonly<Record<string, readonly [string, readonly number[]]>> = {
  shutvillage: ['fieldset', [FIELDSET.shuthouse, FIELDSET.shuthouse2]], eelhouse: ['marshset', [MARSHSET.stilthouse, MARSHSET.stilthouse2]], charcoaltown: ['marshset', [MARSHSET.stilthouse2]],
  ashvillage: ['highset', [HIGHSET.ashroof]], ovenhouse: ['highset', [HIGHSET.minehouse, HIGHSET.minehouse2]],
};
/** 部屋を、見た目の種類に合わせて飾る。 */
export const dressRoom = (b: Build, id: string, look: Look): void => { if (OUT[look]) outdoor(b, id, look); else furnish(b, id, look as SmallLook); };
function outdoor(b: Build, id: string, look: Look): void {
  const s = b.stage(id), { rng } = b, last = id === 'z';
  if (look === 'hamlet') {
    if (id !== 'y') {
      const own = HOMES[b.def.id ?? ''], burnt = !own || rng.chance(0.2) ? rng.chance(0.3) : false;
      b.houses(s, last ? 6 : rng.int(2, 4), s.r * 0.8, own && !burnt ? { kind: own[0], v: () => rng.pick(own[1]), a0: rng.range(0, 6) } : { kind: burnt ? 'burnthouse' : 'house', v: () => rng.int(0, 2), a0: rng.range(0, 6), ruin: 0.6 });
    }
    if (id === 'c') b.put('well', 0, s.x + 30, s.y - 20); if (id === 'b' || id === 'd') b.field(s.x + s.r * 0.3, s.y + s.r * 0.3, 130, 90, 0.3, true); if (id === 'y') b.graves(s, 4, 3, 0.05, 0.3);
    b.pots(id, 4); if (rng.chance(0.5)) b.put('handcart', 0, s.x - s.r * 0.4, s.y + s.r * 0.35, rng.range(0, 6));
  } else if (look === 'camp') {
    for (let i = 0; i < 3; i++) { const a = rng.range(0, 6.28), x = s.x + Math.cos(a) * s.r * 0.6, y = s.y + Math.sin(a) * s.r * 0.6; if (!b.nearRoad(x, y, 50)) b.put('camp', 0, x, y, rng.range(0, 6)); }
    b.wall('palisade', b.arc(s, s.r * 0.95, rng.range(0, 6), rng.range(7, 9), 8), { gap: 0.55 }); if (rng.chance(0.5)) b.put('wreckcart', 0, s.x + s.r * 0.35, s.y - s.r * 0.3, rng.range(0, 6));
    b.relic('spear', s.x - 30, s.y + 40); b.brazier(s.x + s.r * 0.45, s.y + s.r * 0.2, 150);
  } else if (look === 'grove') {
    b.ring(id, rng.chance(0.5) ? 'rock' : 'stump', () => rng.int(0, 1), 6, 0.8, false); if (last || rng.chance(0.4)) b.ring(id, 'gibbet', 0, 3, 0.6);
    if (id === 'y') b.put('wayshrine', 0, s.x, s.y - 20); b.relic('flowers', s.x + s.r * 0.3, s.y); b.light(s.x - s.r * 0.35, s.y + s.r * 0.2, 150, 12, [0.6, 0.85, 0.7], { k: 0.6, fire: false, pulse: true, flicker: 0 });
  } else {
    if (id === 'c' || last) b.put('fountain', 0, s.x + (last ? 0 : 40), s.y - s.r * 0.35); for (let i = 0; i < 2; i++) { const a = rng.range(0, 6.28), x = s.x + Math.cos(a) * s.r * 0.7, y = s.y + Math.sin(a) * s.r * 0.7; if (!b.nearRoad(x, y, 50)) b.put('stall', 0, x, y, a); }
    b.pots(id, 4); b.brazier(s.x - s.r * 0.5, s.y + s.r * 0.3, 160);
  }
}

export const BYWAY_LIST: readonly Byway[] = [
  // 農地と古戦場
  { id: 'orchard', name: '実らない果樹園', land: 'field', at: 'orchardway', level: 3, look: 'grove', shape: 0, trick: 'graves', foes: [['gleaner*2', 'zombie*3'], ['crow*5'], ['hanged*2', 'gleaner'], ['gleaner', 'rat*5'], ['tree*2', 'rat*4']], owner: '枝切りのヨスト', last: ['hanged', 'tree*2', 'gleaner*2'], note: 'orchard-row', note2: 'orchard-basket' },
  { id: 'shutvillage', name: '戸の開かない村', land: 'field', at: 'shutway', level: 5, look: 'hamlet', shape: 1, trick: 'wards', foes: [['zombie*4', 'rat*5'], ['pavise', 'zombie*4'], ['dog*4'], ['skeleton*3', 'pavise'], ['gleaner*3', 'rat*3']], owner: '戸板のグレーテ', last: ['gleaner', 'pavise', 'zombie*4'], note: 'shut-door', note2: 'shut-count' },
  { id: 'taxcamp', name: '徴税人の野営地', land: 'field', at: 'taxway', level: 7, look: 'camp', shape: 4, trick: 'lamps', foes: [['skeleton*4', 'banner'], ['archer*2', 'pavise', 'skeleton*2'], ['dog*3', 'rat*3'], ['deadknight', 'pavise', 'archer*2'], ['cart', 'rat*5']], owner: '徴税人ルドルフ', last: ['deadknight', 'pavise*2', 'skeleton*3'], note: 'tax-list', note2: 'tax-chest' },
  { id: 'bonepit', name: '古戦場の骨穴', land: 'field', at: 'pitway', level: 8, look: 'tomb', shape: 2, trick: 'pulls', foes: [['skeleton*4', 'rat*4'], ['hanged*2'], ['skeleton*4', 'banner'], ['deadknight', 'skeleton*3'], ['rat*6', 'skeleton*3']], owner: '骨選りの老兵', last: ['deadknight', 'skeleton*5', 'banner'], note: 'pit-tag', note2: 'pit-sort' },
  { id: 'sheepfold', name: '羊のいない囲い', land: 'field', at: 'shepway', level: 4, look: 'grove', shape: 8, trick: 'order', marks: ['犬', '狼', '鴉', '羊'], order: [2, 0, 3, 1], foes: [['dog*4'], ['zombie*3', 'rat*3'], ['crow*4'], ['gleaner*2', 'dog*2'], ['gleaner*2', 'rat*5']], owner: '二十匹目', last: ['horse', 'dog*4'], note: 'shep-count', note2: 'shep-bell' },
  { id: 'drywell', name: '借り井戸の村', land: 'field', at: 'wellway', level: 6, look: 'hamlet', shape: 9, trick: 'race', foes: [['rat*7'], ['hanged*3'], ['pavise', 'zombie*3'], ['gleaner*2', 'zombie*3'], ['rat*6']], owner: '水番のエルゼ', last: ['hanged*2', 'rat*5', 'zombie*3'], note: 'well-rope', note2: 'well-list' },
  { id: 'beehives', name: '蜂のいない養蜂場', land: 'field', at: 'beeway', level: 3, look: 'grove', shape: 10, trick: 'wards', foes: [['gleaner*2', 'zombie*3'], ['crow*5'], ['rat*7'], ['dog*3', 'crow*2'], ['zombie*3', 'gleaner*2']], owner: '蜂飼いのエンマ', last: ['hanged', 'crow*4', 'gleaner*2'], note: 'bee-lot', note2: 'bee-chair' },
  { id: 'wagonyard', name: '待ちぼうけの荷駅', land: 'field', at: 'wagonway', level: 8, look: 'camp', shape: 11, trick: 'call', foes: [['zombie*5', 'rat*4'], ['pavise*2', 'skeleton*3'], ['horse*2', 'zombie*2'], ['gleaner*2', 'rat*6'], ['deadknight', 'pavise', 'zombie*2']], owner: '順番を売る男', last: ['cart', 'zombie*4', 'pavise'], note: 'wagon-queue', note2: 'wagon-first' },
  // 沼と森
  { id: 'eelhouse', name: '鰻番の小屋跡', land: 'marsh', at: 'eelway', level: 11, look: 'hamlet', shape: 3, trick: 'lamps', foes: [['bloated*2', 'leech*6'], ['hanged*3'], ['stilt*2'], ['leech*7', 'zombie*3'], ['boglight*2', 'hanged*2']], owner: '鰻番ペーター', last: ['bloated', 'worm', 'leech*6'], note: 'eel-rope', note2: 'eel-meal' },
  { id: 'sunkway', name: '沈み道', land: 'marsh', at: 'sunkenway', level: 13, look: 'grove', shape: 0, trick: 'graves', foes: [['hanged*4'], ['tree*2', 'hanged*2'], ['worm*2', 'leech*3'], ['bloated', 'stilt*2'], ['leech*6', 'boglight*2']], owner: '道標の男', last: ['hanged', 'tree*2', 'boglight*2'], note: 'sunk-post', note2: 'sunk-boots' },
  { id: 'singinghole', name: '歌う洞', land: 'marsh', at: 'singway', level: 14, look: 'cave', shape: 4, trick: 'call', foes: [['boglight*3'], ['bell', 'wraith*3'], ['leech*5', 'worm'], ['wraith*3', 'bloated*2'], ['worm', 'stilt*2']], owner: '低い声の聖歌隊長', last: ['bell', 'wraith*3', 'boglight*2'], note: 'sing-wall', note2: 'sing-boy' },
  { id: 'charcoaltown', name: '炭焼きの村', land: 'marsh', at: 'charway', level: 15, look: 'hamlet', shape: 2, trick: 'wards', foes: [['dog*5'], ['werewolf', 'dog*3'], ['zombie*6', 'boglight'], ['werewolf', 'dog*2'], ['tree', 'hanged*4']], owner: '煤のアグネス', last: ['werewolf', 'dog*4'], note: 'char-kiln', note2: 'char-dogs' },
  { id: 'saltpans', name: '塩焼きの釜場', land: 'marsh', at: 'saltway', level: 13, look: 'cellar', shape: 9, trick: 'order', marks: ['火', '骨', '潮', '塩'], order: [2, 0, 3, 1], foes: [['bloated*2', 'leech*3'], ['zombie*4', 'stilt*2'], ['hanged*3', 'bloated'], ['leech*5', 'stilt*2'], ['worm*2', 'boglight*2']], owner: '釜を離れない兄弟', last: ['bloated*2', 'stilt*2'], note: 'salt-prayer', note2: 'salt-pan' },
  { id: 'watchpost', name: '森の見張り小屋', land: 'marsh', at: 'watchway', level: 15, look: 'camp', shape: 8, trick: 'race', foes: [['dog*5'], ['boglight*3'], ['tree*2', 'crow*3'], ['werewolf', 'dog*3'], ['hanged*3', 'stilt*2']], owner: '梯子を外した見張り', last: ['hanged', 'dog*4', 'boglight*2'], note: 'watch-fire', note2: 'watch-boot' },
  { id: 'candlehouse', name: '蝋燭造りの家', land: 'marsh', at: 'candleway', level: 16, look: 'cellar', shape: 10, trick: 'order', marks: ['型', '芯', '蝋', '油'], order: [1, 3, 2, 0], foes: [['boglight*2', 'wraith*2'], ['bloated*2'], ['zombie*5', 'leech*5'], ['hanged*3', 'boglight*2'], ['stilt*2', 'wraith*2']], owner: '蝋を掬う姉妹', last: ['bloated', 'wraith', 'hanged*2', 'boglight'], note: 'candle-make', note2: 'candle-ten' },
  { id: 'snarewood', name: '罠師の森', land: 'marsh', at: 'snareway', level: 14, look: 'grove', shape: 9, trick: 'pulls', foes: [['dog*4', 'hanged'], ['hanged*3'], ['tree*2', 'crow*3'], ['leech*6', 'worm'], ['werewolf', 'dog*3']], owner: '罠師ヴィム', last: ['werewolf', 'hanged*2', 'dog*2'], note: 'snare-week', note2: 'snare-last' },
  // 高地と灰の荒野
  { id: 'gaol', name: '坑夫の牢', land: 'high', at: 'gaolway', level: 19, look: 'mine', shape: 1, trick: 'pulls', foes: [['armor*2', 'skeleton*3'], ['beetle*6'], ['climber*2'], ['climber', 'skeleton*4'], ['coal*2', 'zombie*4']], owner: '鍵束のオットー', last: ['armor', 'climber*2', 'skeleton*3'], note: 'gaol-tally', note2: 'gaol-key' },
  { id: 'windgraves', name: '風の墓原', land: 'high', at: 'windway', level: 21, look: 'camp', shape: 0, trick: 'graves', foes: [['wraith*3', 'kite'], ['kite*4'], ['skeleton*4', 'archer*2'], ['climber*2', 'skeleton*2'], ['kite', 'skeleton*4']], owner: '旗を畳まない騎士', last: ['climber', 'kite*2', 'archer*2'], note: 'wind-flag', note2: 'wind-row' },
  { id: 'kilnunder', name: '窯の下の蔵', land: 'high', at: 'kilnway', level: 22, look: 'cellar', shape: 3, trick: 'call', foes: [['coal*3'], ['zombie*5', 'beetle*3'], ['armor*2'], ['beetle*5', 'coal*2'], ['wraith*3']], owner: '灰汁飲みのドーラ', last: ['coal*2', 'armor*2'], note: 'kiln-cup', note2: 'kiln-bread' },
  { id: 'ashvillage', name: '灰に埋もれた村', land: 'high', at: 'ashway', level: 23, look: 'hamlet', shape: 4, trick: 'lamps', foes: [['zombie*5', 'coal*2'], ['wraith*4'], ['climber*2', 'zombie*3'], ['armor', 'coal*2'], ['coal*2', 'wraith*2']], owner: '屋根を守る父', last: ['armor', 'zombie*4', 'coal*2'], note: 'ash-roof', note2: 'ash-dolls' },
  { id: 'foundry', name: '鳴らない鐘の鋳場', land: 'high', at: 'foundway', level: 21, look: 'mine', shape: 9, trick: 'call', foes: [['bell', 'coal*2'], ['armor*2', 'coal'], ['climber*2', 'skeleton*3'], ['beetle*6'], ['wraith*3', 'bell']], owner: '鋳物師ハインツ', last: ['bell', 'armor*2', 'coal*2'], note: 'found-mold', note2: 'found-tongue' },
  { id: 'ovenhouse', name: '最後の竈', land: 'high', at: 'ovenway', level: 24, look: 'hamlet', shape: 8, trick: 'order', marks: ['名', '麦', '灰', '骨'], order: [2, 3, 1, 0], foes: [['zombie*5', 'beetle*3'], ['wraith*3'], ['armor', 'coal*2'], ['climber', 'wraith*2'], ['coal*3', 'zombie*3']], owner: '竈番のロッテ', last: ['coal', 'wraith*3', 'zombie*4'], note: 'oven-order', note2: 'oven-shoes' },
  { id: 'echomine', name: '返事をする坑', land: 'high', at: 'echoway', level: 20, look: 'mine', shape: 8, trick: 'lamps', foes: [['zombie*4', 'climber*2'], ['beetle*4', 'coal'], ['climber*2', 'beetle*3'], ['wraith*4'], ['armor*2', 'climber']], owner: '呼び役のハンス', last: ['bell', 'climber*2', 'wraith*2'], note: 'echo-rule', note2: 'echo-marks' },
  { id: 'masoncamp', name: '石工の飯場', land: 'high', at: 'masonway', level: 20, look: 'camp', shape: 2, trick: 'graves', foes: [['skeleton*5'], ['armor*2', 'climber'], ['zombie*5', 'coal'], ['climber', 'skeleton*4'], ['kite*3']], owner: '墓石を彫る親方', last: ['armor', 'skeleton*4', 'coal'], note: 'mason-order', note2: 'mason-own' },
  // 聖都
  { id: 'tannery', name: '革なめしの通り', land: 'city', at: 'tanway', level: 27, look: 'town', shape: 1, trick: 'wards', foes: [['zombie*6', 'hand*5'], ['hand*6', 'penitent'], ['armor*2'], ['deadknight', 'penitent*2'], ['organ*2']], owner: '皮剥ぎのヴェンツェル', last: ['penitent', 'hand*5', 'organ'], note: 'tan-hide', note2: 'tan-gate' },
  { id: 'namestore', name: '名簿の蔵', land: 'city', at: 'nameway', level: 28, look: 'crypt', shape: 2, trick: 'pulls', foes: [['wraith*4'], ['armor*2', 'hand*4'], ['deadknight*3'], ['wraith*3', 'penitent'], ['armor', 'organ*2']], owner: '名を写す書記', last: ['wraith', 'penitent', 'hand', 'armor*2'], note: 'name-shelf', note2: 'name-blank' },
  { id: 'hospice', name: '施療院', land: 'city', at: 'hospway', level: 28, look: 'town', shape: 4, trick: 'lamps', foes: [['hand*6'], ['zombie*6', 'hand*4'], ['organ*2'], ['wraith*2', 'penitent*2'], ['deadknight*2', 'zombie*3']], owner: '最後の施療師', last: ['penitent', 'organ', 'wraith*3'], note: 'hosp-bed', note2: 'hosp-door' },
  { id: 'underbells', name: '鐘楼の下', land: 'city', at: 'bellway', level: 29, look: 'crypt', shape: 0, trick: 'call', foes: [['bell', 'deadknight*2'], ['armor*3'], ['hand*4', 'wraith*3'], ['bell*2', 'hand*4'], ['deadknight*3', 'penitent']], owner: '鐘を止めた男', last: ['bell', 'penitent*2', 'deadknight'], note: 'bell-rope', note2: 'bell-count' },
  { id: 'mint', name: '貨幣打ちの蔵', land: 'city', at: 'mintway', level: 28, look: 'crypt', shape: 9, trick: 'race', foes: [['armor*3'], ['deadknight*3'], ['hand*5', 'penitent'], ['wraith*3'], ['armor', 'organ*2']], owner: '裏を彫らない男', last: ['armor*2', 'deadknight*2', 'hand*3'], note: 'mint-die', note2: 'mint-wage' },
  { id: 'schoolhouse', name: '習い字の家', land: 'city', at: 'schoolway', level: 29, look: 'town', shape: 8, trick: 'order', marks: ['空', '墓', '番人', '門'], order: [3, 2, 1, 0], foes: [['zombie*4', 'hand*5'], ['wraith*3'], ['organ*2', 'wraith'], ['deadknight*2', 'penitent'], ['hand*5', 'penitent']], owner: '夜の先生', last: ['wraith', 'zombie*4', 'hand*5'], note: 'school-lesson', note2: 'school-bench' },
  { id: 'laundry', name: '白布の洗い場', land: 'city', at: 'washway', level: 28, look: 'town', shape: 10, trick: 'race', foes: [['wraith*3', 'hand*3'], ['zombie*6'], ['penitent*2', 'wraith'], ['deadknight*3'], ['hand*6', 'wraith*2']], owner: '布を数える洗い女', last: ['wraith', 'wraith*3', 'zombie*4'], note: 'wash-rule', note2: 'wash-line' },
  { id: 'coffinshop', name: '棺屋の裏庭', land: 'city', at: 'coffinway', level: 28, look: 'town', shape: 11, trick: 'wards', foes: [['zombie*5', 'hand*4'], ['armor*2'], ['penitent', 'hand*5'], ['wraith*3', 'deadknight'], ['deadknight*2', 'organ']], owner: '寸法を取る棺屋', last: ['armor', 'hand*5', 'zombie*3'], note: 'coffin-size', note2: 'coffin-small' },
];
export const BYWAY_SITES: readonly SiteDef[] = BYWAY_LIST.map(bywaySite);
