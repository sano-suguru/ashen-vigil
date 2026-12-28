// 道中の寄り道：小さな廃村・陣の跡・墓所・洞・町の一角。道の作りと、そこにいた者の話が一つずつ違う。
import { cut, Scene, type Plan } from '../paths/plan';
import { UNDER } from '../paths/depths';
import { STAIRS } from '../paths/descent';
import { STREETS } from '../paths/city';
import { CRAGS } from '../paths/high';
import { FENS } from '../paths/marsh';
import { FARMS } from '../paths/field';
import type { Barrier } from '../carve';
import type { Biome } from '../../terrain';
import { type Build, type SiteDef, B_ASH, B_BATTLE, B_FARM, B_FOREST, B_HIGH, B_SWAMP, G_GRASS, G_GRAVE, G_OLDROAD, G_PAVE, G_ROAD, G_ROCK, G_RUIN, G_SWAMP, G_VILLAGE } from '../site';
import { arena } from '../arena';
import { furnish, type SmallLook } from './small';
import { dig, lining, threshold } from '../land/threshold';
import { FIELDSET } from '../../land/fieldset';
import { MARSHSET } from '../../land/marshset';
import { HIGHSET } from '../../land/highset';

export type Look = 'hamlet' | 'camp' | 'grove' | 'town' | SmallLook;
export interface Byway {
  id: string; name: string; land: string; at: string; level: number; look: Look;
  /** 部屋ごとの群れ。奥に近い物ほど後ろに書く。 */
  foes: readonly (readonly string[])[];
  /** 奥の主。名を持つ敵と、その供。 */
  owner: string; last: readonly string[];
  /** 奥の階なら、上の場所。owner が主の名（bosses の id）になる。 */
  up?: string;
  note: string; note2?: string;
  /** 奥の階へ下りる途中の階の時：次の階とその口の名。via は、次の階から見た途中の階。 */
  next?: readonly [string, string]; via?: string;
}
const OUT: Partial<Record<Look, { biome: Record<string, Biome>; barrier: Record<string, Barrier>; road: number }>> = {
  hamlet: { biome: { field: B_FARM, marsh: B_SWAMP, high: B_ASH }, barrier: { field: 'forest', marsh: 'forest', high: 'thicket' }, road: G_ROAD },
  camp: { biome: { field: B_BATTLE, marsh: B_FOREST, high: B_HIGH }, barrier: { field: 'thicket', marsh: 'forest', high: 'cliff' }, road: G_OLDROAD },
  grove: { biome: { field: B_FOREST, marsh: B_SWAMP, high: B_HIGH }, barrier: { field: 'forest', marsh: 'water', high: 'cliff' }, road: G_OLDROAD },
  town: { biome: { city: B_FARM }, barrier: { city: 'town' }, road: G_PAVE },
};
export const PLANS: Record<string, Plan> = { ...FARMS, ...FENS, ...CRAGS, ...STREETS, ...STAIRS, ...UNDER };

export function bywaySite(o: Byway): SiteDef {
  const plan = PLANS[o.id];
  if (!plan) throw new Error('地形の指定がない場所 ' + o.id);
  const out = OUT[o.look], stone = o.look === 'tomb' || o.look === 'crypt' || o.look === 'cellar';
  const stages: SiteDef['stages'] = {};
  for (const [k, [x, y, r]] of Object.entries(plan.rooms)) stages[k] = [x, y, r];
  const down = !!o.up && !o.next, guard = o.next && plan.stair === undefined ? o.id + '/guard' : undefined;
  const need = guard ? 'won:' + guard : plan.stair || undefined;
  const floor = lining(o.id);
  return {
    notes: o.note2 ? [o.note, o.note2] : [o.note],
    stages, links: plan.links, plain: true, id: o.id, name: o.name, land: o.land, level: o.level,
    biome: out ? out.biome[o.land] : o.look === 'cave' ? B_SWAMP : B_HIGH, barrier: out ? out.barrier[o.land] : 'cliff',
    ...(out ? {} : { indoor: true, dark: plan.dark ?? 0.83, ...floor }),
    road: out?.road ?? floor.floor ?? (stone ? G_PAVE : G_ROCK),
    dig: (b, id) => id === 'in' ? dig(b, o.id, 'in', 'a') : cut(b, plan, id),
    exits: [
      { at: 'in', to: o.via ?? o.up ?? o.land, label: o.up ? '上へ戻る' : '外へ出る', look: out ? 'road' : 'stair', arrive: o.at },
      ...(o.next ? [{ at: 'z', to: o.next[0], label: o.next[1], look: 'stair' as const, need, arrive: 'in' }] : []),
    ],
    ground(b) {
      const material = out ? (o.look === 'hamlet' ? G_VILLAGE : o.look === 'town' ? G_PAVE : o.look === 'camp' ? G_RUIN : G_GRASS) :
        stone ? (o.look === 'cellar' ? G_RUIN : G_GRAVE) : o.look === 'cave' ? G_SWAMP : G_ROCK;
      for (const id of Object.keys(stages)) {
        if (id === 'in' || plan.spare?.includes(id)) continue;
        const s = b.stage(id);
        b.c.patch(s.x, s.y, s.r * (out ? 0.79 : 0.38), material, [G_ROAD, G_PAVE, G_OLDROAD]);
      }
    },
    build(b) {
      threshold(b, o.id, 'in', 'a');
      for (const id of Object.keys(stages)) {
        if (id === 'in') continue;
        if (plan.spare?.includes(id) || id === 'z' && down) { b.empty(id, 1); continue; }
        dressRoom(b, id, o.look);
      }
      const scene = new Scene(b, o);
      plan.set(scene);
      for (const [id, i, rank, key] of plan.bands) {
        b.pack(id, o.foes[i], { k0: 0.13, k1: 0.65, rank, guard: key ? o.id + '/' + key : undefined });
      }
      for (const [id, tier, when] of plan.coffers) b.chest(id, tier, { when });
      b.note(plan.notes[0], o.note, stone ? ['gravestone', 3, 0] : ['relic', 0, 0]);
      if (o.note2) b.note(plan.notes[1] ?? 'z', o.note2);
      if (plan.seal) b.shutGate(plan.seal, 'z', 'barricade', 0.5, 0, 64);
      const s = b.stage(plan.holder ?? 'z');
      b.pack({ x: s.x, y: s.y }, o.last, down ? { boss: o.owner, r: 4 } : { rank: 2, r: Math.min(76, s.r * 0.39), name: o.owner, guard, wake: plan.wake });
      if (down) {
        const [a, d] = plan.links.find(([u, v]) => u === 'z' || v === 'z')!;
        arena(b, 'z', o.owner, b.dir(a === 'z' ? d : a, 'z'));
      }
    },
  };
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
  { id: 'orchard', name: '実らない果樹園', land: 'field', at: 'orchardway', level: 3, look: 'grove', foes: [['gleaner*2', 'zombie*3'], ['crow*5'], ['hanged*2', 'gleaner'], ['gleaner', 'rat*5'], ['tree*2', 'rat*4']], owner: '枝切りのヨスト', last: ['hanged', 'tree*2', 'gleaner*2'], note: 'orchard-row', note2: 'orchard-basket' },
  { id: 'shutvillage', name: '戸の開かない村', land: 'field', at: 'shutway', level: 5, look: 'hamlet', foes: [['zombie*4', 'rat*5'], ['pavise', 'zombie*4'], ['dog*4'], ['skeleton*3', 'pavise'], ['gleaner*3', 'rat*3']], owner: '戸板のグレーテ', last: ['gleaner', 'pavise', 'zombie*4'], note: 'shut-door', note2: 'shut-count' },
  { id: 'taxcamp', name: '徴税人の野営地', land: 'field', at: 'taxway', level: 7, look: 'camp', foes: [['skeleton*4', 'banner'], ['archer*2', 'pavise', 'skeleton*2'], ['dog*3', 'rat*3'], ['deadknight', 'pavise', 'archer*2'], ['cart', 'rat*5']], owner: '徴税人ルドルフ', last: ['deadknight', 'pavise*2', 'skeleton*3'], note: 'tax-list', note2: 'tax-chest' },
  { id: 'bonepit', name: '古戦場の骨穴', land: 'field', at: 'pitway', level: 8, look: 'tomb', foes: [['skeleton*4', 'rat*4'], ['hanged*2'], ['skeleton*4', 'banner'], ['deadknight', 'skeleton*3'], ['rat*6', 'skeleton*3']], owner: '骨選りの老兵', last: ['deadknight', 'skeleton*5', 'banner'], note: 'pit-tag', note2: 'pit-sort' },
  { id: 'sheepfold', name: '羊のいない囲い', land: 'field', at: 'shepway', level: 4, look: 'grove', foes: [['dog*4'], ['zombie*3', 'rat*3'], ['crow*4'], ['gleaner*2', 'dog*2'], ['gleaner*2', 'rat*5']], owner: '二十匹目', last: ['horse', 'dog*4'], note: 'shep-count', note2: 'shep-bell' },
  { id: 'drywell', name: '借り井戸の村', land: 'field', at: 'wellway', level: 6, look: 'hamlet', foes: [['rat*7'], ['hanged*3'], ['pavise', 'zombie*3'], ['gleaner*2', 'zombie*3'], ['rat*6']], owner: '水番のエルゼ', last: ['hanged*2', 'rat*5', 'zombie*3'], note: 'well-rope', note2: 'well-list' },
  { id: 'beehives', name: '蜂のいない養蜂場', land: 'field', at: 'beeway', level: 3, look: 'grove', foes: [['gleaner*2', 'zombie*3'], ['crow*5'], ['rat*7'], ['dog*3', 'crow*2'], ['zombie*3', 'gleaner*2']], owner: '蜂飼いのエンマ', last: ['hanged', 'crow*4', 'gleaner*2'], note: 'bee-lot', note2: 'bee-chair' },
  { id: 'wagonyard', name: '待ちぼうけの荷駅', land: 'field', at: 'wagonway', level: 8, look: 'camp', foes: [['zombie*5', 'rat*4'], ['pavise*2', 'skeleton*3'], ['horse*2', 'zombie*2'], ['gleaner*2', 'rat*6'], ['deadknight', 'pavise', 'zombie*2']], owner: '順番を売る男', last: ['cart', 'zombie*4', 'pavise'], note: 'wagon-queue', note2: 'wagon-first' },
  // 沼と森
  { id: 'eelhouse', name: '鰻番の小屋跡', land: 'marsh', at: 'eelway', level: 11, look: 'hamlet', foes: [['bloated*2', 'leech*6'], ['hanged*3'], ['stilt*2'], ['leech*7', 'zombie*3'], ['boglight*2', 'hanged*2']], owner: '鰻番ペーター', last: ['bloated', 'worm', 'leech*6'], note: 'eel-rope', note2: 'eel-meal' },
  { id: 'sunkway', name: '沈み道', land: 'marsh', at: 'sunkenway', level: 13, look: 'grove', foes: [['hanged*4'], ['tree*2', 'hanged*2'], ['worm*2', 'leech*3'], ['bloated', 'stilt*2'], ['leech*6', 'boglight*2']], owner: '道標の男', last: ['hanged', 'tree*2', 'boglight*2'], note: 'sunk-post', note2: 'sunk-boots' },
  { id: 'singinghole', name: '歌う洞', land: 'marsh', at: 'singway', level: 14, look: 'cave', foes: [['boglight*3'], ['bell', 'wraith*3'], ['leech*5', 'worm'], ['wraith*3', 'bloated*2'], ['worm', 'stilt*2']], owner: '低い声の聖歌隊長', last: ['bell', 'wraith*3', 'boglight*2'], note: 'sing-wall', note2: 'sing-boy' },
  { id: 'charcoaltown', name: '炭焼きの村', land: 'marsh', at: 'charway', level: 15, look: 'hamlet', foes: [['dog*5'], ['werewolf', 'dog*3'], ['zombie*6', 'boglight'], ['werewolf', 'dog*2'], ['tree', 'hanged*4']], owner: '煤のアグネス', last: ['werewolf', 'dog*4'], note: 'char-kiln', note2: 'char-dogs' },
  { id: 'saltpans', name: '塩焼きの釜場', land: 'marsh', at: 'saltway', level: 13, look: 'cellar', foes: [['bloated*2', 'leech*3'], ['zombie*4', 'stilt*2'], ['hanged*3', 'bloated'], ['leech*5', 'stilt*2'], ['worm*2', 'boglight*2']], owner: '釜を離れない兄弟', last: ['bloated*2', 'stilt*2'], note: 'salt-prayer', note2: 'salt-pan' },
  { id: 'watchpost', name: '森の見張り小屋', land: 'marsh', at: 'watchway', level: 15, look: 'camp', foes: [['dog*5'], ['boglight*3'], ['tree*2', 'crow*3'], ['werewolf', 'dog*3'], ['hanged*3', 'stilt*2']], owner: '梯子を外した見張り', last: ['hanged', 'dog*4', 'boglight*2'], note: 'watch-fire', note2: 'watch-boot' },
  { id: 'candlehouse', name: '蝋燭造りの家', land: 'marsh', at: 'candleway', level: 16, look: 'cellar', foes: [['boglight*2', 'wraith*2'], ['bloated*2'], ['zombie*5', 'leech*5'], ['hanged*3', 'boglight*2'], ['stilt*2', 'wraith*2']], owner: '蝋を掬う姉妹', last: ['bloated', 'wraith', 'hanged*2', 'boglight'], note: 'candle-make', note2: 'candle-ten' },
  { id: 'snarewood', name: '罠師の森', land: 'marsh', at: 'snareway', level: 14, look: 'grove', foes: [['dog*4', 'hanged'], ['hanged*3'], ['tree*2', 'crow*3'], ['leech*6', 'worm'], ['werewolf', 'dog*3']], owner: '罠師ヴィム', last: ['werewolf', 'hanged*2', 'dog*2'], note: 'snare-week', note2: 'snare-last' },
  // 高地と灰の荒野
  { id: 'gaol', name: '坑夫の牢', land: 'high', at: 'gaolway', level: 19, look: 'mine', foes: [['armor*2', 'skeleton*3'], ['beetle*6'], ['climber*2'], ['climber', 'skeleton*4'], ['coal*2', 'zombie*4']], owner: '鍵束のオットー', last: ['armor', 'climber*2', 'skeleton*3'], note: 'gaol-tally', note2: 'gaol-key' },
  { id: 'windgraves', name: '風の墓原', land: 'high', at: 'windway', level: 21, look: 'camp', foes: [['wraith*3', 'kite'], ['kite*4'], ['skeleton*4', 'archer*2'], ['climber*2', 'skeleton*2'], ['kite', 'skeleton*4']], owner: '旗を畳まない騎士', last: ['climber', 'kite*2', 'archer*2'], note: 'wind-flag', note2: 'wind-row' },
  { id: 'kilnunder', name: '窯の下の蔵', land: 'high', at: 'kilnway', level: 22, look: 'cellar', foes: [['coal*3'], ['zombie*5', 'beetle*3'], ['armor*2'], ['beetle*5', 'coal*2'], ['wraith*3']], owner: '灰汁飲みのドーラ', last: ['coal*2', 'armor*2'], note: 'kiln-cup', note2: 'kiln-bread' },
  { id: 'ashvillage', name: '灰に埋もれた村', land: 'high', at: 'ashway', level: 23, look: 'hamlet', foes: [['zombie*5', 'coal*2'], ['wraith*4'], ['climber*2', 'zombie*3'], ['armor', 'coal*2'], ['coal*2', 'wraith*2']], owner: '屋根を守る父', last: ['armor', 'zombie*4', 'coal*2'], note: 'ash-roof', note2: 'ash-dolls' },
  { id: 'foundry', name: '鳴らない鐘の鋳場', land: 'high', at: 'foundway', level: 21, look: 'mine', foes: [['bell', 'coal*2'], ['armor*2', 'coal'], ['climber*2', 'skeleton*3'], ['beetle*6'], ['wraith*3', 'bell']], owner: '鋳物師ハインツ', last: ['bell', 'armor*2', 'coal*2'], note: 'found-mold', note2: 'found-tongue' },
  { id: 'ovenhouse', name: '最後の竈', land: 'high', at: 'ovenway', level: 24, look: 'hamlet', foes: [['zombie*5', 'beetle*3'], ['wraith*3'], ['armor', 'coal*2'], ['climber', 'wraith*2'], ['coal*3', 'zombie*3']], owner: '竈番のロッテ', last: ['coal', 'wraith*3', 'zombie*4'], note: 'oven-order', note2: 'oven-shoes' },
  { id: 'echomine', name: '返事をする坑', land: 'high', at: 'echoway', level: 20, look: 'mine', foes: [['zombie*4', 'climber*2'], ['beetle*4', 'coal'], ['climber*2', 'beetle*3'], ['wraith*4'], ['armor*2', 'climber']], owner: '呼び役のハンス', last: ['bell', 'climber*2', 'wraith*2'], note: 'echo-rule', note2: 'echo-marks' },
  { id: 'masoncamp', name: '石工の飯場', land: 'high', at: 'masonway', level: 20, look: 'camp', foes: [['skeleton*5'], ['armor*2', 'climber'], ['zombie*5', 'coal'], ['climber', 'skeleton*4'], ['kite*3']], owner: '墓石を彫る親方', last: ['armor', 'skeleton*4', 'coal'], note: 'mason-order', note2: 'mason-own' },
  // 聖都
  { id: 'tannery', name: '革なめしの通り', land: 'city', at: 'tanway', level: 27, look: 'town', foes: [['zombie*6', 'hand*5'], ['hand*6', 'penitent'], ['armor*2'], ['deadknight', 'penitent*2'], ['organ*2']], owner: '皮剥ぎのヴェンツェル', last: ['penitent', 'hand*5', 'organ'], note: 'tan-hide', note2: 'tan-gate' },
  { id: 'namestore', name: '名簿の蔵', land: 'city', at: 'nameway', level: 28, look: 'crypt', foes: [['wraith*4'], ['armor*2', 'hand*4'], ['deadknight*3'], ['wraith*3', 'penitent'], ['armor', 'organ*2']], owner: '名を写す書記', last: ['wraith', 'penitent', 'hand', 'armor*2'], note: 'name-shelf', note2: 'name-blank' },
  { id: 'hospice', name: '施療院', land: 'city', at: 'hospway', level: 28, look: 'town', foes: [['hand*6'], ['zombie*6', 'hand*4'], ['organ*2'], ['wraith*2', 'penitent*2'], ['deadknight*2', 'zombie*3']], owner: '最後の施療師', last: ['penitent', 'organ', 'wraith*3'], note: 'hosp-bed', note2: 'hosp-door' },
  { id: 'underbells', name: '鐘楼の下', land: 'city', at: 'bellway', level: 29, look: 'crypt', foes: [['bell', 'deadknight*2'], ['armor*3'], ['hand*4', 'wraith*3'], ['bell*2', 'hand*4'], ['deadknight*3', 'penitent']], owner: '鐘を止めた男', last: ['bell', 'penitent*2', 'deadknight'], note: 'bell-rope', note2: 'bell-count' },
  { id: 'mint', name: '貨幣打ちの蔵', land: 'city', at: 'mintway', level: 28, look: 'crypt', foes: [['armor*3'], ['deadknight*3'], ['hand*5', 'penitent'], ['wraith*3'], ['armor', 'organ*2']], owner: '裏を彫らない男', last: ['armor*2', 'deadknight*2', 'hand*3'], note: 'mint-die', note2: 'mint-wage' },
  { id: 'schoolhouse', name: '習い字の家', land: 'city', at: 'schoolway', level: 29, look: 'town', foes: [['zombie*4', 'hand*5'], ['wraith*3'], ['organ*2', 'wraith'], ['deadknight*2', 'penitent'], ['hand*5', 'penitent']], owner: '夜の先生', last: ['wraith', 'zombie*4', 'hand*5'], note: 'school-lesson', note2: 'school-bench' },
  { id: 'laundry', name: '白布の洗い場', land: 'city', at: 'washway', level: 28, look: 'town', foes: [['wraith*3', 'hand*3'], ['zombie*6'], ['penitent*2', 'wraith'], ['deadknight*3'], ['hand*6', 'wraith*2']], owner: '布を数える洗い女', last: ['wraith', 'wraith*3', 'zombie*4'], note: 'wash-rule', note2: 'wash-line' },
  { id: 'coffinshop', name: '棺屋の裏庭', land: 'city', at: 'coffinway', level: 28, look: 'town', foes: [['zombie*5', 'hand*4'], ['armor*2'], ['penitent', 'hand*5'], ['wraith*3', 'deadknight'], ['deadknight*2', 'organ']], owner: '寸法を取る棺屋', last: ['armor', 'hand*5', 'zombie*3'], note: 'coffin-size', note2: 'coffin-small' },
];
export const BYWAY_SITES: readonly SiteDef[] = BYWAY_LIST.map(bywaySite);
