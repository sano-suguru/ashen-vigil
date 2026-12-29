// 第二の土地：沼と森。水位の上がった宿場道は沈み、残った人は沼の上に家を渡して暮らしている。
import { CAM_BASE } from '../../../game/constants';
import { bridgeCells } from '../carve';
import { G_WATER } from '../../surface';
import { FREE } from '../../zone';
import { REMNANT as R } from '../../land/remnantset';
import { down } from './deep';
import { type SiteDef, type Build, B_SWAMP, B_FOREST, G_BRIDGE, G_PAVE, G_ROAD, G_RUIN, G_GRAVE, G_VILLAGE } from '../site';
import { EX_POLE } from '../../execution';
import { arena } from '../arena';
import { smallSite } from './small';
import { MARSHSET } from '../../land/marshset';

/** 沼の上の集落の、家の並び始め。 */
const STILT_A0 = 0.35;
/** 水辺の葦と枯れ木、濡れた石。 */
function wetEdge(b: Build, ids: readonly string[], n = 9): void {
  const { rng } = b;
  for (const id of ids) for (let i = 0; i < n; i++) { const p = b.spotIn(id, 0.72, 1.02, 6); b.decor('reeds', rng.int(0, 3), p.x, p.y); if (i % 4 === 0) { const q = b.spotIn(id, 0.8, 1, 12); b.put('snag', rng.int(0, 2), q.x, q.y, rng.range(0, 6)); } }
}

export const MARSH: SiteDef = {
  id: 'marsh', name: '沼と森', land: 'home', level: 10, cap: 17, biome: B_SWAMP, barrier: 'forest', road: G_ROAD,
  stages: {
    home: [3780, 2160, 170], dike: [3260, 2060, 260, 1.2], fork: [2660, 2240, 230], landing: [2320, 2860, 210], stilts: [1820, 2620, 320, 1.1],
    toabbey: [2940, 3480, 190], flat: [2140, 3520, 260, 1.2], toinn: [1240, 3500, 180], drowned: [820, 2740, 230], sluice: [3420, 2940, 200],
    wood: [2780, 1340, 290], charcoal: [3480, 1120, 220], totree: [2380, 560, 190], hollow: [1760, 1500, 250], tochapel: [760, 1240, 190], graves: [1100, 1960, 230], den: [1480, 760, 190], eelway: [3700, 3560, 130], sunkenway: [420, 1880, 130], singway: [760, 640, 130], charway: [3160, 560, 130], saltway: [480, 3560, 130], watchway: [3800, 1560, 130], candleway: [370, 1370, 130], snareway: [1170, 490, 130],
  },
  links: [['home', 'dike', 78], ['dike', 'fork', 68], ['fork', 'landing', 58], ['landing', 'stilts', 60], ['landing', 'toabbey', 54], ['toabbey', 'flat', 50], ['landing', 'flat', 54], ['flat', 'toinn', 58], ['toinn', 'drowned', 46], ['drowned', 'stilts', 48], ['dike', 'sluice', 48], ['sluice', 'toabbey', 46],
    ['fork', 'wood', 60], ['dike', 'charcoal', 48], ['charcoal', 'wood', 48], ['wood', 'totree', 58], ['wood', 'hollow', 54], ['fork', 'hollow', 52], ['hollow', 'graves', 52], ['graves', 'stilts', 50], ['graves', 'tochapel', 56], ['hollow', 'den', 44], ['totree', 'den', 44], ['sluice', 'eelway', 40], ['graves', 'sunkenway', 40], ['tochapel', 'singway', 40], ['charcoal', 'charway', 40], ['toinn', 'saltway', 40], ['charcoal', 'watchway', 40], ['tochapel', 'candleway', 40], ['den', 'snareway', 40]],
  regions: [['wood', 1.8, B_FOREST], ['charcoal', 1.8, B_FOREST], ['totree', 2, B_FOREST], ['den', 1.8, B_FOREST], ['hollow', 1.4, B_FOREST], ['tochapel', 1.7, B_FOREST]],
  exits: [{ at: 'home', to: 'home', label: '聖堂へ戻る', look: 'gate' }, { at: 'toabbey', to: 'abbey', label: '鐘の沈んだ修道院へ' }, { at: 'toinn', to: 'inn', label: '沈んだ宿場へ' }, { at: 'totree', to: 'tree', label: '首吊りの巨木へ' }, { at: 'tochapel', to: 'chapel', label: '灯の消えない礼拝堂へ' },
    { at: 'den', to: 'wolfden', label: '獣の穴へ', look: 'stair' }, { at: 'drowned', to: 'saltcellar', label: '塩蔵の跡へ', look: 'stair' }, { at: 'eelway', to: 'eelhouse', label: '鰻番の小屋へ' }, { at: 'sunkenway', to: 'sunkway', label: '沈み道へ' }, { at: 'singway', to: 'singinghole', label: '洞へ', look: 'stair' }, { at: 'charway', to: 'charcoaltown', label: '炭焼きの村へ' }, { at: 'saltway', to: 'saltpans', label: '釜場へ', look: 'stair' }, { at: 'watchway', to: 'watchpost', label: '見張り小屋へ' }, { at: 'candleway', to: 'candlehouse', label: '蝋燭造りの家へ', look: 'stair' }, { at: 'snareway', to: 'snarewood', label: '罠師の森へ' }],
  dig(b, id) {
    if (id === 'landing') {
      b.c.along([b.stage('landing'), b.stage('sluice')], 87);
      b.c.along([b.stage('toabbey'), b.pt(2830, 3215), b.pt(2860, 3054), b.pt(2863, 2948)], 36);
    }
    return false;
  },
  ground(b) {
    // 網を繕う桟橋は、舟の行く手に届く手前で切れる。修道院側から歩いて来ても刃が届く。
    const a = b.pt(2863, 2948), q = b.pt(2863, 3080), p = b.pt(2863, 3014);
    const dock = { ...p, half: 62, ang: Math.atan2(a.y - q.y, a.x - q.x), kind: 'wood' as const, i: 0, river: -1 };
    b.z.bridges.push(dock);
    // 渡河用の橋にある岸の余白は、桟橋の端では水の上に出てしまう。
    bridgeCells(b.z, { ...dock, half: dock.half - 18 }, k => { b.z.ground[k] = G_BRIDGE; b.z.nav[k] = FREE; });
    b.c.road([b.stage('toabbey'), b.pt(2830, 3215), q], 8, G_ROAD);
    b.clear.push({ ...p, r: 104 });
  },
  // 集落の池：真ん中の沈め場と、道の来ない側の家の下。
  ponds(b) {
    const st = b.stage('stilts'), out = [{ x: st.x + 6, y: st.y - 86, r: 50 }];
    for (let i = 0; i < 9; i++) { const a = STILT_A0 + (i / 9) * 6.283, p = b.off('stilts', a, 292); if (!b.nearRoad(p.x, p.y, 150)) out.push({ ...p, r: 96 }); }
    // 水門の抜け水。中心は二艘が行き違う。水際には二本の陸路を残す。
    for (let i = 0; i <= 9; i++) {
      const p = b.pt(2575 + 590 * i / 9, 2879 + 42 * i / 9);
      out.push({ ...p, r: !i || i === 9 ? 96 : 114 + 16 * Math.sin(2.1 * i) });
    }
    return out;
  },
  build(b) {
    const { rng } = b, dk = b.stage('dike'), fk = b.stage('fork'), st = b.stage('stilts'), ld = b.stage('landing'), sl = b.stage('sluice'), wd = b.stage('wood');
    wetEdge(b, ['dike', 'fork', 'landing', 'flat', 'drowned', 'sluice', 'stilts', 'graves']);
    // 堤：水を止めていた土手。切れた所から沼が広がった。
    b.wall('palisade', b.arc(dk, 230, b.dir('dike', 'sluice') - 1, b.dir('dike', 'sluice') + 1, 5), { gap: 0.4 });
    b.put('wreckcart', 0, dk.x - 80, dk.y + 60, 0.5); b.note({ x: dk.x + 70, y: dk.y - 60 }, 'marsh-dike');
    b.pack('dike', ['leech*5', 'zombie*2'], { k0: 0.2 }); b.pack('dike', ['hanged*3'], { k0: 0.5 }); b.packOn('dike', 'fork', 0.55, ['zombie*3', 'bloated']);
    b.post({ x: fk.x + 20, y: fk.y - 40 }, ['hanged*2', 'leech*3']); b.note({ x: fk.x - 70, y: fk.y + 10 }, 'marsh-fork');
    const cross = b.dir('landing', 'sluice');
    for (const side of [-1, 1]) {
      const a = side === -1 ? cross : cross + Math.PI;
      const id = side === -1 ? 'pier' : 'lock';
      const p = b.off(side === -1 ? 'landing' : 'sluice', a, 138);
      b.z.marks.set(id, p);
      b.face('remnantset', R.capstan, { x: p.x + Math.sin(a) * 54, y: p.y - Math.cos(a) * 54 }, a);
      b.spot('ferry', p, side === -1 ? '水門まで渡る' : '船着き場まで渡る', { id, r: 41 });
      b.clear.push({ ...p, r: 70 });
    }
    const net = b.pt(2870, 2900);
    b.z.marks.set('fishnet', net);
    b.face('remnantset', R.fishnet, net, cross, { tag: 'fishnet', low: true });
    // 渡し場と、沼の上の集落。杭の上の家が輪になり、真ん中に沈め場がある。
    b.face('townmark', 3, { x: ld.x + 40, y: ld.y - 70 }, 1.57); b.put('wreck', rng.int(0, 4), ld.x + Math.sin(cross) * 126, ld.y - Math.cos(cross) * 126, rng.range(0, 6.28)); b.ring('flat', 'driftwood', () => rng.int(0, 2), 6, 0.8, false); b.pack('landing', ['zombie*4', 'worm'], { k0: 0.5 }); b.pots('landing', 5);
    b.c.patch(st.x, st.y, 240, G_VILLAGE, [G_ROAD]);
    // 家はどれも杭の上。道の来ない側は池の縁に張り出し、戸口から真ん中の沈め場へ渡し板を敷く。
    for (let i = 0, k = 0; i < 9; i++) {
      const a = STILT_A0 + (i / 9) * 6.283, p = b.off('stilts', a, 238); if (b.nearRoad(p.x, p.y, 78)) continue;
      // 荷を揚げる一角に家を建てない。手前に屋根を掛けると、舟で買い物をする足場まで覆う。
      if (i === 1) {
        const q = b.off('stilts', a, 273);
        const afloat = b.z.ground[b.z.cellOf(q.x, q.y)] === G_WATER;
        b.put('marshset', afloat ? MARSHSET.sunkboat : MARSHSET.keelup, q.x, q.y, a - 1.28);
        b.yard.push({ ...q, r: 82 });
        continue;
      }
      b.face('marshset', k++ % 3 === 1 ? MARSHSET.stilthouse2 : MARSHSET.stilthouse, p, a + Math.PI); b.yard.push({ ...p, r: 86 });
      const q = b.off('stilts', a, 146); if (k % 2) b.face('marshset', MARSHSET.duckboard, q, a + Math.PI / 2);
    }
    b.put('marshset', MARSHSET.skiff, st.x + 90, st.y + 50, 0.1);
    b.put('marshset', MARSHSET.nets, st.x - 100, st.y + 40, -0.1);
    b.put('marshset', MARSHSET.lamppole, st.x + 28, st.y - 21); b.put('marshset', MARSHSET.eelpots, st.x - 96, st.y - 62, 0.4);
    b.light(st.x + 88, st.y + 66, 150); b.light(st.x - 98, st.y + 56, 150); b.brazier(st.x + 10, st.y + 90); b.empty('stilts', 0.9);
    b.spot('trade', { x: st.x + 90, y: st.y + 86 }, '舟に並ぶ品を見る', { data: 'stilts', r: 30 });
    b.spot('npc', { x: st.x - 40, y: st.y - 30 }, '話す', { data: 'sinker', r: 30 });
    b.spot('npc', { x: st.x + 128, y: st.y + 20 }, '話す', { data: 'eelwife', r: 28 });
    b.spot('npc', { x: st.x - 130, y: st.y + 84 }, '話す', { id: 'nils', data: 'nils', r: 30, unless: 'join:ferry' });
    // 水門：鍵のかかったままの番小屋。
    b.put('marshset', MARSHSET.lockhouse, sl.x - 15, sl.y - 82);
    b.clear.push({ x: sl.x - 15, y: sl.y - 82, r: 58 });
    b.pack('sluice', ['eel', 'bloated', 'zombie*4'], { k0: 0.3 }); b.pack('sluice', ['stilt*2'], { k0: 0.4, rank: 1 }); b.chest('sluice', 2);
    b.keep('key', { x: sl.x + 60, y: sl.y + 30 });
    b.pack('flat', ['zombie*6'], { k0: 0.1 }); b.pack('flat', ['bloated', 'crow*3'], { k0: 0.4 }); b.pack('flat', ['stilt*2', 'leech*3'], { k0: 0.5, rank: 2 }); b.chest('flat', 1); b.packOn('flat', 'toinn', 0.5, ['bloated', 'hanged*3']);
    b.pack('drowned', ['zombie*5', 'hanged*2'], { k0: 0.3 }); b.pack('drowned', ['boglight*3'], { k0: 0.5 }); b.chest(b.off('drowned', 1.24, 98), 2); b.houses(b.stage('drowned'), 3, 170, { kind: 'burnthouse', v: () => rng.int(0, 2), a0: 0.2 });
    b.pack('toabbey', ['zombie*4', 'bell'], { k0: 0.4 });
    // 森：炭焼きの窯と、獣の通り道。
    b.put('townmark', 2, b.stage('charcoal').x, b.stage('charcoal').y - 40, 1.57); b.pack('charcoal', ['tree*2', 'zombie*3'], { k0: 0.5 }); b.chest('charcoal', 2); b.pots('charcoal', 7); b.note({ x: b.stage('charcoal').x + 80, y: b.stage('charcoal').y + 40 }, 'marsh-kiln');
    b.pack('wood', ['tree*3'], { k0: 0.4 }); b.pack('wood', ['dog*4'], { k0: 0.2 }); b.pack('wood', ['hanged*4', 'crow*3'], { k0: 0.5 }); b.chest('wood', 1);
    b.put('oratory', 1, wd.x, wd.y - 60, 1.57);
    b.pack('hollow', ['werewolf', 'dog*3'], { k0: 0.1, rank: 1 }); b.pack('hollow', ['tree', 'boglight*2'], { k0: 0.5 }); b.chest('hollow', 2);
    b.pack('den', ['werewolf*2'], { k0: 0.4 }); b.pack('totree', ['hanged*4'], { k0: 0.4 }); for (let i = 0; i < 4; i++) { const p = b.spotIn('totree', 0.4, 0.9, 14); b.put('execution', EX_POLE, p.x, p.y, 0); }
    b.graves(b.stage('graves'), 6, 4, 0.2, 0.7); b.pack('graves', ['leech*6', 'boglight*2'], { k0: 0.4 }); b.pack('graves', ['hanged', 'stilt*2'], { k0: 0.5 }); b.note('graves', 'marsh-graves');
    b.pack('tochapel', ['wraith*4'], { k0: 0.4 }); b.packOn('fork', 'wood', 0.5, ['dog*4']); b.packOn('hollow', 'graves', 0.5, ['zombie*2', 'tree']); b.packOn('dike', 'charcoal', 0.5, ['hanged*3']); b.packOn('sluice', 'toabbey', 0.5, ['keel']);
  },
};

/** 鐘の沈んだ修道院：水に囲まれた三つの鐘楼。決まった順に鳴らすと、沈んだ堂の水が引く。 */
export const ABBEY: SiteDef = {
  id: 'abbey', name: '鐘の沈んだ修道院', land: 'marsh', level: 11, biome: B_SWAMP, barrier: 'water', road: G_PAVE,
  exits: [{ at: 'in', to: 'marsh', label: '沼へ戻る' }, down('nave', 'abbeymid', 'toller', '回廊へ下りる')],
  stages: { in: [3660, 3400, 180], jetty: [3080, 3240, 230, 1.2], court: [2400, 2760, 330, 1.1], low: [2960, 2220, 210], garth: [1560, 3140, 260], thin: [860, 2820, 210], dorm: [1420, 2200, 250, 1.2], crack: [2040, 1720, 220], scriptorium: [820, 1720, 200], locks: [1420, 1140, 180], nave: [2280, 760, 340, 1.1] },
  links: [['in', 'jetty', 66], ['jetty', 'court', 58], ['court', 'low', 46], ['court', 'garth', 52], ['garth', 'thin', 44], ['garth', 'dorm', 48], ['court', 'dorm', 50], ['thin', 'scriptorium', 38], ['dorm', 'scriptorium', 42], ['dorm', 'crack', 46], ['low', 'crack', 40], ['scriptorium', 'locks', 42], ['crack', 'locks', 46], ['locks', 'nave', 60, 0.02]],
  ground(b) { for (const id of ['court', 'dorm', 'nave', 'crack', 'low', 'thin']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.8, G_RUIN, [G_PAVE]); } },
  build(b) {
    const { rng } = b, ct = b.stage('court'), dm = b.stage('dorm'), nv = b.stage('nave'), lk = b.stage('locks');
    wetEdge(b, ['in', 'jetty', 'garth', 'locks', 'scriptorium'], 11);
    b.post(b.off('in', b.dir('in', 'jetty') + 1.1, 80)); b.note(b.off('jetty', b.dir('jetty', 'court') + 0.8, 120), 'abbey-rule');
    b.pack('jetty', ['zombie*3', 'hanged*2'], { k0: 0.2 }); b.pots('jetty', 6); b.packOn('jetty', 'court', 0.6, ['eel', 'leech*4']);
    b.face('landmark', 0, { x: ct.x, y: ct.y - 90 }, 1.57); b.put('fountain', 0, ct.x, ct.y + 100, 0);
    b.pack('court', ['zombie*3', 'stilt'], { k0: 0.4 }); b.pack('court', ['bell', 'wraith*2'], { k0: 0.5 }); b.pack('court', ['hanged*2', 'boglight*2'], { k0: 0.5, rank: 1 }); b.chest('court', 1);
    // 三つの鐘。鳴らす順は、写字室の銘に残っている。
    ([['low', 'belllow', '低い鐘を鳴らす', ['bloated*2', 'zombie*3']], ['crack', 'bellcrack', '割れた鐘を鳴らす', ['bell', 'wraith*3']], ['thin', 'bellthin', '細い鐘を鳴らす', ['hanged*5', 'bloated']]] as const).forEach(([id, bell, label, foes], i) => {
      const s = b.stage(id); b.empty(id, 0.5); b.put('belltower', 0, s.x, s.y - 46, 1.57);
      b.spot('bell', { x: s.x, y: s.y + 14 }, label, { id: bell, data: bell, r: 38 });
      b.ring(id, 'colonnade', () => rng.int(0, 1), 5, 0.72); b.pack(id, foes, { k0: 0.35 }); b.pack({ x: s.x + 60, y: s.y + 90 }, ['zombie*4', 'leech*4'], { r: 90, ...(i === 1 ? { rank: 2 } : {}) });
    });
    b.graves(b.stage('garth'), 5, 4, 0.05, 0.6); b.pack('garth', ['zombie*5', 'bloated*2'], { k0: 0.3 }); b.pack('garth', ['stilt*2'], { k0: 0.4 }); b.chest('garth', 2);
    b.ring('dorm', 'tomb', () => rng.int(0, 7), 6, 0.6); b.pack('dorm', ['wraith*4'], { k0: 0.2 }); b.pack('dorm', ['boglight', 'wraith*3'], { k0: 0.5 }); b.light(dm.x, dm.y + 20, 150); b.chest('dorm', 1); b.pots('dorm', 6);
    const sc = b.stage('scriptorium'); b.houses(sc, 2, 130, { kind: 'storehouse', v: () => 0, a0: 0.7 }); b.note({ x: sc.x + 10, y: sc.y + 20 }, 'abbey-order'); b.light(sc.x + 34, sc.y + 24, 140); b.pack('scriptorium', ['wraith*2', 'stilt'], { k0: 0.4, rank: 2 }); b.chest('scriptorium', 2);
    b.packOn('garth', 'thin', 0.5, ['zombie*4']); b.packOn('dorm', 'crack', 0.5, ['stilt*2', 'leech*4']); b.packOn('scriptorium', 'locks', 0.5, ['hanged*3', 'zombie*2']);
    b.pack('locks', ['hanged*3', 'bell'], { k0: 0.2 }); b.shutGate('locks', 'nave', 'barricade', 0.35, 0); b.brazier(lk.x - 70, lk.y + 40); b.brazier(lk.x + 70, lk.y + 40);
    b.empty('nave', 1); arena(b, 'nave', 'toller', b.dir('locks', 'nave'));
    b.pack({ x: nv.x, y: nv.y - 20 }, ['toller'], { boss: 'toller', r: 4 });
  },
};

/** 沈んだ宿場：毒の霧。吊り灯をつなぐ所だけが息のできる道になる。 */
export const INN: SiteDef = {
  id: 'inn', name: '沈んだ宿場', land: 'marsh', level: 13, biome: B_SWAMP, barrier: 'thicket', dark: 0.42, road: G_ROAD,
  exits: [{ at: 'in', to: 'marsh', label: '沼へ戻る' }, down('hall', 'innmid', 'plague', '帳場の下へ')],
  stages: { in: [440, 640, 170], street: [1000, 900, 230, 1.2], stable: [1640, 620, 210], well: [1560, 1400, 260], mews: [820, 1840, 210], tannery: [2300, 960, 220], square: [2280, 1960, 300], bath: [3060, 1420, 210], cemetery: [1520, 2560, 240], stores: [3160, 2320, 220], lane: [2620, 2800, 180], hall: [2900, 3460, 330] },
  links: [['in', 'street', 66], ['street', 'stable', 50], ['street', 'well', 56], ['street', 'mews', 46], ['mews', 'well', 44], ['stable', 'tannery', 46], ['well', 'tannery', 46], ['well', 'square', 58], ['tannery', 'bath', 44], ['bath', 'square', 46], ['mews', 'cemetery', 46], ['cemetery', 'square', 48], ['square', 'stores', 48], ['stores', 'lane', 44], ['square', 'lane', 54], ['lane', 'hall', 62, 0.02]],
  ground(b) { b.z.fog = 2.6; for (const id of ['street', 'well', 'square', 'hall']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.8, G_VILLAGE, [G_ROAD]); } },
  build(b) {
    const { rng } = b, sq = b.stage('square'), hl = b.stage('hall'), ln = b.stage('lane');
    b.post(b.off('in', b.dir('in', 'street') + 1.2, 70)); b.note(b.off('in', b.dir('in', 'street') - 0.8, 90), 'inn-sign');
    (['street', 'well', 'tannery', 'square', 'cemetery'] as const).forEach((id, i) => {
      const s = b.stage(id);
      b.empty(id, 0.32);
      b.spot('light', { x: s.x, y: s.y + 10 }, '吊り灯をともす', {
        id: `lamp${i}`, data: `lamp${i}`, r: 34, look: ['remnantset', R.darkLamp, 0], after: ['remnantset', R.innLamp, 0],
      });
    });
    for (const [id, n] of [['street', 5], ['well', 5], ['square', 7], ['mews', 4]] as const) b.houses(b.stage(id), n, b.stage(id).r * 0.86, { kind: 'burnthouse', v: () => rng.int(0, 2), a0: rng.range(0, 1) });
    b.put('well', 0, b.stage('well').x + 80, b.stage('well').y - 40);
    b.pack('street', ['stilt*2'], { k0: 0.5 }); b.pack('stable', ['leech*5', 'zombie*3'], { k0: 0.3 }); b.chest('stable', 1); b.pack('well', ['bloated*2', 'zombie*4'], { k0: 0.5 }); b.pack('mews', ['hanged*3'], { k0: 0.3 }); b.chest('mews', 2);
    b.pack('tannery', ['bloated*3'], { k0: 0.5 }); b.pack('tannery', ['zombie*3', 'leech*4'], { k0: 0.5 }); b.pots('tannery', 6); b.pack('bath', ['boglight*2', 'bloated'], { k0: 0.3, rank: 2 }); b.chest('bath', 2); b.note('bath', 'inn-doctor');
    b.pack('square', ['bloated*2', 'zombie*5'], { k0: 0.5 }); b.pack('square', ['hanged*3', 'boglight'], { k0: 0.5 }); b.face('landmark', 10, { x: sq.x, y: sq.y - 130 }, 1.57);
    b.graves(b.stage('cemetery'), 5, 3, 0.1, 0.7); b.pack('cemetery', ['worm*2', 'zombie*4'], { k0: 0.5 }); b.chest('cemetery', 1);
    b.pack('stores', ['leech*7'], { k0: 0.2 }); b.pack('stores', ['bloated*3'], { k0: 0.4, rank: 1 }); b.chest('stores', 2); b.pots('stores', 8); b.note('stores', 'inn-book');
    b.keep('doll', b.spotIn('mews', 0.1, 0.5));
    b.packOn('street', 'stable', 0.5, ['zombie*3']); b.packOn('well', 'square', 0.5, ['bloated', 'zombie', 'stilt']); b.packOn('mews', 'cemetery', 0.5, ['crow*5']); b.packOn('square', 'stores', 0.5, ['hanged*3']);
    b.pack('lane', ['bloated*2', 'stilt'], { k0: 0.2 }); b.brazier(ln.x - 70, ln.y); b.brazier(ln.x + 70, ln.y);
    b.empty('hall', 1); arena(b, 'hall', 'plague', b.dir('lane', 'hall'));
    b.pack({ x: hl.x, y: hl.y }, ['plague'], { boss: 'plague', r: 4 });
  },
};

/** 首吊りの巨木：どの道も幹へ集まる。根の心をどれか断つか、根に生垣を裂かせる。 */
export const TREE: SiteDef = {
  id: 'tree', name: '首吊りの巨木', land: 'marsh', level: 14, biome: B_FOREST, barrier: 'forest', dark: 0.3,
  exits: [{ at: 'in', to: 'marsh', label: '森の外へ戻る' }, down('trunk', 'treemid', 'root', '洞へ潜る')],
  stages: { in: [2060, 3760, 170], glade: [2100, 3180, 260, 1.2], ropes: [1320, 2860, 230], heart0: [700, 2240, 220], bog: [2900, 2820, 220], heart1: [3480, 2180, 220], ring: [2080, 2380, 270], nests: [1000, 1400, 210], heart2: [2180, 760, 230], thorn: [3220, 1200, 220], roots: [2780, 1960, 150], trunk: [1790, 1540, 315] },
  links: [['in', 'glade', 68], ['glade', 'ropes', 52], ['glade', 'bog', 50], ['glade', 'ring', 58], ['ropes', 'heart0', 48], ['ropes', 'ring', 46], ['bog', 'heart1', 48], ['bog', 'ring', 46], ['heart0', 'nests', 44], ['nests', 'heart2', 44, 0.04], ['heart2', 'thorn', 46], ['thorn', 'heart1', 44], ['ring', 'roots', 50], ['thorn', 'roots', 42], ['roots', 'trunk', 58, 0.01]],
  build(b) {
    const tr = b.stage('trunk'), rt = b.stage('roots');
    b.post(b.off('in', b.dir('in', 'glade') + 1.2, 70)); b.note(b.off('in', b.dir('in', 'glade') - 0.8, 90), 'tree-boards');
    for (const id of ['glade', 'ropes', 'ring', 'nests', 'heart0', 'heart1', 'heart2'] as const) for (let i = 0; i < 4; i++) { const p = b.spotIn(id, 0.5, 0.95, 14); b.put('execution', EX_POLE, p.x, p.y, 0); }
    b.pack('glade', ['hanged*4'], { k0: 0.2 }); b.pack('glade', ['dog*5'], { k0: 0.5 }); b.pack('glade', ['tree*2', 'crow*3'], { k0: 0.6 }); b.chest('glade', 1);
    b.pack('ropes', ['hanged*4', 'boglight'], { k0: 0.2 }); b.chest('ropes', 2); b.pack('bog', ['worm*2', 'bloated*2'], { k0: 0.3 }); b.pack('bog', ['tree*3'], { k0: 0.5 }); b.chest('bog', 1); wetEdge(b, ['bog']);
    (['heart0', 'heart1', 'heart2'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.45); b.pack({ x: s.x, y: s.y - 10 }, ['rootheart'], { guard: `tree/${id}`, r: 4, rank: 0 });
      b.pack(id, [['hanged*4', 'tree*2'], ['werewolf', 'tree*2'], ['wraith*3', 'tree*2']][i], { k0: 0.5 }); b.pack(id, [['zombie*3', 'leech*4'], ['crow*6'], ['stilt*2', 'hanged']][i], { k0: 0.55 });
      b.z.lights.push({ x: s.x, y: s.y - 10, r: 170, z: 16, rgb: [0.85, 0.28, 0.15], k: 0.56, flicker: 0, pulse: true });
    });
    b.pack('nests', ['crow*7'], { k0: 0.1 }); b.pack('nests', ['werewolf*2'], { k0: 0.4, rank: 2 }); b.chest('nests', 2); b.note('nests', 'tree-letter');
    b.pack('ring', ['hanged*3', 'boglight'], { k0: 0.3 }); b.pack('ring', ['tree*3', 'zombie*4'], { k0: 0.5 }); b.pack('thorn', ['tree*3', 'dog*4'], { k0: 0.3 }); b.chest('thorn', 1); b.pots('thorn', 4);
    b.packOn('ropes', 'heart0', 0.5, ['hanged*3']); b.packOn('bog', 'heart1', 0.5, ['zombie*5']); b.packOn('heart0', 'nests', 0.5, ['dog*4']); b.packOn('heart2', 'thorn', 0.5, ['hanged*3', 'tree']); b.packOn('ring', 'roots', 0.5, ['werewolf', 'hanged*2']);
    b.shutGate('roots', 'trunk', 'hedge', 0.35, 0); b.brazier(rt.x - 60, rt.y + 50); b.brazier(rt.x + 60, rt.y + 50);
    b.empty('trunk', 1); arena(b, 'trunk', 'root', b.dir('roots', 'trunk')); { const a = b.dir('roots', 'trunk'), p = b.off('trunk', a - 0.62, 330); b.put('landmark', 7, p.x, p.y, 0); }
    b.pack({ x: tr.x, y: tr.y }, ['root'], { boss: 'root', r: 4 });
  },
};

/** 灯の消えない礼拝堂：五つの灯のうち三つを消すと奥が開く。消すほど暗く、死者は強くなる。 */
export const CHAPEL: SiteDef = {
  id: 'chapel', name: '灯の消えない礼拝堂', land: 'marsh', level: 16, biome: B_FOREST, barrier: 'thicket', dark: 0.35, road: G_PAVE,
  exits: [{ at: 'in', to: 'marsh', label: '森の外へ戻る' }, down('sanctum', 'chapelmid', 'lampkeeper', '寮へ下りる')],
  stages: { in: [3700, 760, 170], approach: [3180, 1080, 240, 1.2], lych: [2560, 1380, 240], north: [1840, 760, 220], yard: [1760, 1720, 330, 1.1], cells: [820, 1240, 220], east: [2780, 2220, 230], south: [1900, 2700, 250], charnel: [900, 2340, 220], cloister: [2820, 3160, 220], porch: [1360, 3260, 170], sanctum: [2300, 3660, 290] },
  links: [['in', 'approach', 66], ['approach', 'lych', 58], ['lych', 'north', 46], ['lych', 'yard', 60], ['north', 'cells', 44], ['yard', 'cells', 46], ['lych', 'east', 48], ['east', 'south', 48], ['yard', 'south', 54], ['yard', 'charnel', 48], ['cells', 'charnel', 42], ['east', 'cloister', 44], ['cloister', 'south', 42], ['charnel', 'porch', 48], ['south', 'porch', 52], ['porch', 'sanctum', 60, 0.02]],
  ground(b) { for (const id of ['yard', 'lych', 'south', 'porch']) { const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 0.8, G_GRAVE, [G_PAVE]); } },
  build(b) {
    const { rng } = b, yd = b.stage('yard');
    b.post(b.off('in', b.dir('in', 'approach') + 1.2, 70)); b.note(b.off('in', b.dir('in', 'approach') - 0.9, 90), 'chapel-rule');
    b.pack('approach', ['boglight*3'], { k0: 0.2 }); b.pack('approach', ['zombie*3', 'leech*5'], { k0: 0.5 });
    // 墓列の北。石台の両側や入口に、林から木や岩が張り出してはいけない。
    const gate = { x: b.stage('lych').x, y: b.stage('lych').y - 30 };
    b.put('lychgate', 0, gate.x, gate.y, 0); b.clear.push({ ...gate, r: 89 });
    b.graves({ x: b.stage('lych').x, y: b.stage('lych').y + 90 }, 6, 2); b.pack('lych', ['stilt*2', 'wraith'], { k0: 0.3 });
    (['north', 'east', 'south', 'charnel', 'cells'] as const).forEach((id, i) => {
      const s = b.stage(id); b.empty(id, 0.4);
      b.z.lights.push({ x: s.x, y: s.y + 8, r: 340, z: 21, rgb: [1, 0.82, 0.52], k: 1.25, flicker: 0.3, fire: true });
      b.spot('snuff', { x: s.x, y: s.y + 8 }, '灯を消す（死者が強くなる）', { id: `snuff${i}`, data: `snuff${i}`, r: 36, look: ['holylamp', 0, 0], after: ['holylamp', 4, 0] });
      // 中央に灯のある所は、列柱の間に一人分の参道を通す。
      b.ring(id, i % 2 ? 'colonnade' : 'tomb', () => rng.int(0, 1), 5, 0.7, true, [Math.PI / 2 - CAM_BASE]);
      b.pack(id, [['hanged*3', 'boglight'], ['hanged', 'leech*3'], ['bloated', 'boglight*3'], ['bloated*2', 'wraith*3'], ['hanged*5', 'wraith']][i], { k0: 0.45 }); b.pack({ x: s.x + 50, y: s.y + 80 }, [['wraith*4'], ['stilt*2'], ['wraith*2', 'boglight*2'], ['wraith*3', 'zombie*3'], ['stilt', 'boglight*2']][i], { wake: `snuff${i}`, r: 100, rank: i % 3 });
    });
    b.face('landmark', 4, { x: yd.x, y: yd.y - 110 }, 1.57); b.graves({ x: yd.x - 20, y: yd.y + 130 }, 7, 3, 0.05, 0.4); b.pack('yard', ['wraith*4', 'banner'], { k0: 0.5 }); b.pack('yard', ['zombie*5'], { k0: 0.5 }); b.pack('yard', ['hanged*3'], { k0: 0.4, rank: 2 });
    b.chest('north', 1); b.chest('charnel', 2); b.chest('cloister', 2); b.pots('cloister', 6); b.pack('cloister', ['bloated*2', 'boglight'], { k0: 0.3 }); b.note('cloister', 'chapel-keeper');
    // 灯をすべて消した者にだけ見つかる櫃。
    const hd = b.off('cells', 1.2, 110); b.spot('chest', hd, '床下の櫃を開ける', { id: 'dark-chest', data: '3', look: ['chest', 1, 0], when: 'dark', r: 32 });
    const sm = b.stage('sanctum'), pc = b.stage('porch');
    b.pack('porch', ['wraith', 'hanged*3'], { k0: 0.2 }); b.shutGate('porch', 'sanctum', 'barricade', 0.35, 0); b.brazier(pc.x - 60, pc.y + 60); b.brazier(pc.x + 60, pc.y + 60);
    b.empty('sanctum', 1); arena(b, 'sanctum', 'lampkeeper', b.dir('porch', 'sanctum'));
    b.pack({ x: sm.x, y: sm.y }, ['lampkeeper'], { boss: 'lampkeeper', r: 4 });
    b.packOn('lych', 'east', 0.5, ['wraith*2', 'leech*5']); b.packOn('yard', 'south', 0.5, ['zombie*6']); b.packOn('north', 'cells', 0.5, ['hanged*4']); b.packOn('charnel', 'porch', 0.5, ['boglight*2']);
  },
};

export const MARSH_SITES: readonly SiteDef[] = [MARSH, ABBEY, INN, TREE, CHAPEL,
  smallSite({ id: 'wolfden', name: '獣の穴', land: 'marsh', level: 12, look: 'cave', foes: [['dog*6'], ['werewolf', 'dog*2'], ['leech*6'], ['worm*2', 'dog*3']], last: ['werewolf*2', 'dog*3'], note: 'den-name' }),
  smallSite({ id: 'saltcellar', name: '沈んだ塩蔵', land: 'marsh', level: 13, look: 'cellar', foes: [['bloated*3'], ['zombie*6', 'hanged*2'], ['boglight*2'], ['worm*2', 'leech*3']], last: ['bloated*3', 'stilt'], note: 'salt-count' }),
];
