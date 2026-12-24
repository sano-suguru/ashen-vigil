// 道中の寄り道：小さな廃村・陣の跡・墓所・洞・町の一角。奥を開ける仕掛けと、そこにいた者の話が一つずつ違う。
import type { Barrier } from '../carve';
import type { Biome } from '../../terrain';
import { type Build, type SiteDef, B_ASH, B_BATTLE, B_FARM, B_FOREST, B_HIGH, B_SWAMP, G_GRASS, G_GRAVE, G_OLDROAD, G_PAVE, G_ROAD, G_ROCK, G_RUIN, G_SWAMP, G_VILLAGE } from '../site';
import { furnish, type SmallLook } from './small';

/** 奥の間を開ける仕掛け。pulls 三つの楔を抜く／lamps 灯を継ぐ／wards 番の群れを倒す／graves 名のない墓を探す／call 鐘で呼び集めて凌ぐ。 */
export type Trick = 'pulls' | 'lamps' | 'wards' | 'graves' | 'call';
type Look = 'hamlet' | 'camp' | 'grove' | 'town' | SmallLook;
export interface Byway {
  id: string; name: string; land: string; at: string; level: number; look: Look; shape: number; trick: Trick;
  /** 部屋ごとの群れ。奥に近い物ほど後ろに書く。 */
  foes: readonly (readonly string[])[];
  /** 奥の主。名を持つ敵と、その供。 */
  owner: string; last: readonly string[];
  /** 奥の階なら、上の場所。owner が主の名（bosses の id）になる。 */
  up?: string;
  note: string; note2?: string;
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
    ...shape, id: o.id, name: o.name, land: o.land, level: o.level, biome: out ? out.biome[o.land] : o.look === 'cave' ? B_SWAMP : B_HIGH, barrier: out ? out.barrier[o.land] : 'cliff',
    ...(out ? {} : { indoor: true, dark: 0.92 }), road: out?.road ?? (stone ? G_PAVE : G_ROCK),
    exits: [{ at: 'in', to: o.up ?? o.land, label: o.up ? '上へ戻る' : '外へ出る', look: out ? 'road' : 'stair', arrive: o.at }],
    ground(b) {
      for (const id of [...rooms, 'y', 'z']) {
        const s = b.stage(id);
        b.c.patch(s.x, s.y, s.r * 0.85, out ? (o.look === 'hamlet' ? G_VILLAGE : o.look === 'town' ? G_PAVE : o.look === 'camp' ? G_RUIN : G_GRASS) : stone ? (o.look === 'cellar' ? G_RUIN : G_GRAVE) : o.look === 'cave' ? G_SWAMP : G_ROCK, [G_ROAD, G_PAVE, G_OLDROAD]);
      }
    },
    build(b) {
      const i0 = b.stage('in'), z = b.stage('z'); b.brazier(i0.x + 60, i0.y - 40, 160);
      for (const id of [...rooms, 'y', 'z']) if (out) outdoor(b, id, o.look); else furnish(b, id, o.look as SmallLook);
      rooms.forEach((id, i) => { b.pack(id, o.foes[i % o.foes.length], { k0: 0.15, k1: 0.65, ...(i === 3 || i === 6 ? { rank: 1 } : {}) }); });
      trick(b, o);
      b.chest('y', 2); b.chest('b', 1); b.chest('d', 1); b.note('c', o.note, stone ? ['gravestone', 3, 0] : ['relic', 0, 0]); if (o.note2) b.note('e', o.note2);
      // 奥へは一本道。
      const [from] = shape.links.find((l) => l[1] === 'z')!; b.shutGate(from, 'z', 'barricade', 0.5, 0, 70);
      if (o.up) b.chest('g', 2);
      b.empty('z', 0.7); b.pack({ x: z.x, y: z.y }, o.last, o.up ? { boss: o.owner, r: 4 } : { rank: 2, r: 80, name: o.owner });
      const a = b.dir(from, 'z'); b.chest(b.off('z', a, z.r * 0.66), 3); b.brazier(z.x + Math.cos(a + 0.9) * z.r * 0.7, z.y + Math.sin(a + 0.9) * z.r * 0.7); b.brazier(z.x + Math.cos(a - 0.9) * z.r * 0.7, z.y + Math.sin(a - 0.9) * z.r * 0.7);
    },
  };
}

function trick(b: Build, o: Byway): void {
  const near = (id: string): { x: number; y: number } => b.spotIn(id, 0.1, 0.5, 14);
  switch (o.trick) {
    case 'pulls': (['b', 'd', 'c'] as const).forEach((id, i) => { const p = near(id); b.spot('pull', p, '楔を抜く', { id: `key${i}`, r: 30, look: ['stump', i % 2, 0] }); }); return;
    case 'lamps': (['a', 'b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.spot('light', p, '灯を継ぐ', { id: `key${i}`, r: 32, look: ['brazier', 0, 0] }); b.pack({ x: p.x + 90, y: p.y }, o.foes[(i + 2) % o.foes.length], { wake: `key${i}` }); }); return;
    case 'wards': (['b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.pack(p, o.foes[(i + 1) % o.foes.length], { rank: 2, guard: `${o.id}/key${i}` }); }); return;
    case 'graves': (['a', 'b', 'd', 'e'] as const).forEach((id, i) => { const p = near(id); b.spot('break', p, '墓を開ける', { id: `key${i}`, r: 30, look: ['gravestone', i % 4, 0] }); b.pack({ x: p.x, y: p.y + 50 }, o.foes[(i + 1) % o.foes.length], { wake: `key${i}` }); }); return;
    case 'call': { const p = near('e'); b.spot('bell', p, '鐘を鳴らし、待つ', { id: 'key0', r: 34, look: ['noticeboard', 0, 0] }); for (let i = 0; i < 3; i++) for (const s of [0, 1]) b.pack(b.off('e', i * 2 + s * 3.1, 150), o.foes[(i + s) % o.foes.length], { wake: `call${i}` }); }
  }
}

function outdoor(b: Build, id: string, look: Look): void {
  const s = b.stage(id), { rng } = b, last = id === 'z';
  if (look === 'hamlet') {
    if (id !== 'y') b.houses(s, last ? 6 : rng.int(2, 4), s.r * 0.8, { kind: rng.chance(0.3) ? 'burnthouse' : 'house', v: () => rng.int(0, 2), a0: rng.range(0, 6), ruin: 0.6 });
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
  { id: 'orchard', name: '実らない果樹園', land: 'field', at: 'orchardway', level: 3, look: 'grove', shape: 0, trick: 'graves', foes: [['zombie*5'], ['crow*7'], ['hanged*4'], ['zombie*4', 'dog*2'], ['tree*2', 'zombie*4']], owner: '枝切りのヨスト', last: ['hanged', 'tree*2', 'zombie*4'], note: 'orchard-row', note2: 'orchard-basket' },
  { id: 'shutvillage', name: '戸の開かない村', land: 'field', at: 'shutway', level: 5, look: 'hamlet', shape: 1, trick: 'wards', foes: [['zombie*7'], ['zombie*5', 'bloated'], ['dog*6'], ['skeleton*4', 'archer*2'], ['zombie*8']], owner: '戸板のグレーテ', last: ['bloated', 'zombie*9'], note: 'shut-door', note2: 'shut-count' },
  { id: 'taxcamp', name: '徴税人の野営地', land: 'field', at: 'taxway', level: 7, look: 'camp', shape: 4, trick: 'lamps', foes: [['skeleton*6'], ['archer*4', 'skeleton*2'], ['dog*5'], ['deadknight*2', 'skeleton*3'], ['cart', 'skeleton*4']], owner: '徴税人ルドルフ', last: ['deadknight', 'archer*4', 'skeleton*4'], note: 'tax-list', note2: 'tax-chest' },
  { id: 'bonepit', name: '古戦場の骨穴', land: 'field', at: 'pitway', level: 8, look: 'tomb', shape: 2, trick: 'pulls', foes: [['skeleton*7'], ['wraith*3'], ['skeleton*5', 'banner'], ['deadknight*2', 'skeleton*3'], ['worm*2', 'skeleton*4']], owner: '骨選りの老兵', last: ['deadknight', 'skeleton*8', 'banner'], note: 'pit-tag', note2: 'pit-sort' },
  // 沼と森
  { id: 'eelhouse', name: '鰻番の小屋跡', land: 'marsh', at: 'eelway', level: 11, look: 'hamlet', shape: 3, trick: 'lamps', foes: [['bloated*3', 'zombie*3'], ['hanged*5'], ['worm*3'], ['zombie*8'], ['wraith*4', 'hanged*2']], owner: '鰻番ペーター', last: ['bloated', 'worm*2', 'zombie*6'], note: 'eel-rope', note2: 'eel-meal' },
  { id: 'sunkway', name: '沈み道', land: 'marsh', at: 'sunkenway', level: 13, look: 'grove', shape: 0, trick: 'graves', foes: [['hanged*5'], ['tree*2', 'hanged*2'], ['worm*4'], ['bloated*2', 'wraith*3'], ['beetle*7']], owner: '道標の男', last: ['hanged', 'tree*3', 'wraith*3'], note: 'sunk-post', note2: 'sunk-boots' },
  { id: 'singinghole', name: '歌う洞', land: 'marsh', at: 'singway', level: 14, look: 'cave', shape: 4, trick: 'call', foes: [['wraith*5'], ['bell', 'zombie*4'], ['beetle*7'], ['wraith*3', 'bloated*2'], ['worm*3', 'dog*3']], owner: '低い声の聖歌隊長', last: ['bell', 'wraith*6'], note: 'sing-wall', note2: 'sing-boy' },
  { id: 'charcoaltown', name: '炭焼きの村', land: 'marsh', at: 'charway', level: 15, look: 'hamlet', shape: 2, trick: 'wards', foes: [['dog*7'], ['werewolf', 'dog*3'], ['zombie*8', 'banner'], ['werewolf*2'], ['deadknight*2', 'archer*4']], owner: '煤のアグネス', last: ['werewolf', 'dog*6'], note: 'char-kiln', note2: 'char-dogs' },
  // 高地と灰の荒野
  { id: 'gaol', name: '坑夫の牢', land: 'high', at: 'gaolway', level: 19, look: 'mine', shape: 1, trick: 'pulls', foes: [['armor*2', 'skeleton*3'], ['beetle*8'], ['worm*3'], ['deadknight*3'], ['zombie*9', 'banner']], owner: '鍵束のオットー', last: ['armor', 'deadknight*2', 'skeleton*5'], note: 'gaol-tally', note2: 'gaol-key' },
  { id: 'windgraves', name: '風の墓原', land: 'high', at: 'windway', level: 21, look: 'camp', shape: 0, trick: 'graves', foes: [['wraith*5'], ['crow*9'], ['skeleton*6', 'archer*3'], ['deadknight*3'], ['horse*2', 'skeleton*3']], owner: '旗を畳まない騎士', last: ['deadknight', 'horse*2', 'archer*4'], note: 'wind-flag', note2: 'wind-row' },
  { id: 'kilnunder', name: '窯の下の蔵', land: 'high', at: 'kilnway', level: 22, look: 'cellar', shape: 3, trick: 'call', foes: [['bloated*4'], ['zombie*8'], ['armor*3'], ['beetle*6', 'bloated*2'], ['wraith*5']], owner: '灰汁飲みのドーラ', last: ['bloated', 'bloated*2', 'armor*2'], note: 'kiln-cup', note2: 'kiln-bread' },
  { id: 'ashvillage', name: '灰に埋もれた村', land: 'high', at: 'ashway', level: 23, look: 'hamlet', shape: 4, trick: 'lamps', foes: [['zombie*9'], ['wraith*5'], ['deadknight*2', 'zombie*4'], ['armor*3'], ['bloated*2', 'wraith*3']], owner: '屋根を守る父', last: ['armor', 'zombie*8', 'wraith*2'], note: 'ash-roof', note2: 'ash-dolls' },
  // 聖都
  { id: 'tannery', name: '革なめしの通り', land: 'city', at: 'tanway', level: 27, look: 'town', shape: 1, trick: 'wards', foes: [['zombie*9', 'bloated'], ['dog*8'], ['armor*3'], ['deadknight*3', 'archer*3'], ['bloated*3', 'worm*2']], owner: '皮剥ぎのヴェンツェル', last: ['werewolf', 'dog*4', 'bloated*2'], note: 'tan-hide', note2: 'tan-gate' },
  { id: 'namestore', name: '名簿の蔵', land: 'city', at: 'nameway', level: 28, look: 'crypt', shape: 2, trick: 'pulls', foes: [['wraith*5'], ['armor*3', 'skeleton*3'], ['deadknight*4'], ['wraith*4', 'banner'], ['armor*4']], owner: '名を写す書記', last: ['wraith', 'wraith*4', 'armor*2'], note: 'name-shelf', note2: 'name-blank' },
  { id: 'hospice', name: '施療院', land: 'city', at: 'hospway', level: 28, look: 'town', shape: 4, trick: 'lamps', foes: [['bloated*4'], ['zombie*10'], ['hanged*6'], ['wraith*4', 'bloated*2'], ['deadknight*3', 'zombie*4']], owner: '最後の施療師', last: ['bloated', 'hanged*4', 'wraith*3'], note: 'hosp-bed', note2: 'hosp-door' },
  { id: 'underbells', name: '鐘楼の下', land: 'city', at: 'bellway', level: 29, look: 'crypt', shape: 0, trick: 'call', foes: [['bell', 'deadknight*2'], ['armor*4'], ['wraith*6'], ['bell*2', 'skeleton*5'], ['deadknight*4', 'banner']], owner: '鐘を止めた男', last: ['bell', 'armor*2', 'deadknight*3'], note: 'bell-rope', note2: 'bell-count' },
];
export const BYWAY_SITES: readonly SiteDef[] = BYWAY_LIST.map(bywaySite);
