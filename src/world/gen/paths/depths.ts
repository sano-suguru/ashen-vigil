// 深層。戦う場所の外にも、その主の技や生前の暮らしを読み取れるものを残す。
import { CAM_BASE } from '../../../game/constants';
import { type Plan, type ObjectAt, city as c, field as f, marsh as m, high as h, relic, remnant } from './plan';
import { FIELDHOLD } from '../../land/fieldhold';
import { MARSHHOLD } from '../../land/marshhold';
import { HIGHHOLD } from '../../land/highhold';
import { G_BATTLE, G_SWAMP, G_GRAVE, G_ROCK, G_WASTE, G_HOLY, G_RUIN } from '../site';

const yard = (k: keyof typeof FIELDHOLD): ObjectAt => ['fieldhold', FIELDHOLD[k]];
const fen = (k: keyof typeof MARSHHOLD): ObjectAt => ['marshhold', MARSHHOLD[k]];
const hall = (k: keyof typeof HIGHHOLD): ObjectAt => ['highhold', HIGHHOLD[k]];

export const UNDER: Record<string, Plan> = {
  gallowsdeep: {
    rooms: { in: [840, 3140, 156], a: [1450, 2940, 201], b: [940, 1930, 175, 359, 868], c: [2110, 2170, 187, 379, 1736], d: [3100, 2600, 168], e: [3100, 1720, 231], y: [1510, 1300, 140], z: [2240, 763, 384] },
    links: [['in', 'a', 37], ['a', 'c', 61], ['a', 'b', 39], ['a', 'd', 47], ['b', 'y', 32], ['y', 'c', 44], ['c', 'd', 28], ['c', 'e', 46], ['d', 'e', 62], ['c', 'z', 53, 0.03], ['e', 'z', 32]],
    bands: [['b', 1], ['d', 2], ['c', 0], ['e', 3]], notes: ['a', 'e'], coffers: [['y', 3], [s => s.at('d', -58, 44), 2], ['e', 1]], dark: 0.83,
    spare: ['a', 'b', 'c', 'd', 'e'],
    set(s) {
      s.set(yard('MEASURES'), s.at('a', 94, -76)); s.set(yard('ROPEWHEEL'), s.at('e', 111, -107));
      s.rows('b', 'y', yard('HEMPBALES'), 2, 106, 107);
      s.rows('d', 'e', yard('HANKRACK'), 2, 83, 98);
      s.earth('c', G_RUIN, 471);
      for (const i of [0, 1, 2, 3]) {
        const y = -573 + 362 * i, side = i % 2 === 0 ? 1 : -1;
        const p = s.action('loom' + i, s.at('c', -134 * side, y), '巻きついた縄を断つ', yard('WINDER'), { after: yard('WINDER_DOWN') });
        const q = s.mark('post' + i, s.at('c', 132 * side, y + 94));
        s.b.put('fieldhold', FIELDHOLD.LOAD, q.x, q.y, 0, { tag: 'load' + i });
        s.b.clear.push({ ...q, r: 42 });
        s.light(p, 187, [0.93, 0.68, 0.38], 42);
      }
      s.set(f('sheaves'), s.at('e', -78, 89)); s.well(s.at('e'), 294);
      s.scatter(relic('remains'), s.at('y'));
    },
  },
  swordsdeep: {
    rooms: { in: [3480, 1920, 172], a: [2980, 1930, 225], b: [2750, 1240, 149], c: [2070, 1850, 173], d: [2520, 2550, 176], e: [1680, 980, 205], f: [1560, 2720, 163], y: [2050, 3200, 164], z: [845, 1840, 409] },
    links: [['in', 'a', 41], ['a', 'b', 37], ['a', 'd', 54], ['d', 'y', 33], ['d', 'f', 47], ['b', 'e', 34], ['e', 'c', 25], ['c', 'f', 35], ['f', 'y', 36], ['e', 'z', 46], ['f', 'z', 37]],
    bands: [['b', 2], ['d', 0], ['f', 4], ['e', 1]], notes: [s => s.at('a', 9, 93), 'c'], coffers: [['c', 3, undefined, 'nest'], ['y', 2], ['e', 2]], dark: 0.83,
    spare: ['a', 'b', 'c', 'e', 'f', 'y'],
    set(s) {
      for (const k of ['b', 'e', 'f']) {
        s.set(yard('SWORDRACK'), s.at(k, 96, -53)); s.set(yard('HELMCAIRN'), s.at(k, -75, 46));
        s.light(s.at(k, 24, -47), 187);
      }
      s.rows('a', 'c', yard('BLADEWALL'), 3, 116, 123, true);
      s.action('slit', s.across('a', 'c', 149), '武器を背に回して穴をくぐる', yard('DIGHOLE'), { again: true });
      s.action('crawl', s.across('c', 'a', 104), '細い穴を戻る', yard('DIGHOLE'), { again: true });
      s.set(yard('NEST'), s.at('c', -41, -79)); s.well(s.at('c'), 134);
      s.set(f('slabtomb'), s.at('y', 94, -31));
      for (let i = 0; i < 13; i++) s.scatter(relic('sword'), s.at('y', Math.cos(i * 2.38) * (16 + i * 7), Math.sin(i * 2.38) * (16 + i * 7)), i * 0.71);
      s.earth('y', G_BATTLE);
      s.wake('c', 'theft', ['rat*8']);
    },
  },
  bridgedeep: {
    rooms: { in: [690, 3370, 151], a: [1020, 2810, 182], b: [980, 1990, 161], c: [2110, 1970, 207, 1788, 534], d: [3060, 1880, 217], e: [2080, 2890, 193], f: [3010, 3030, 147], y: [2110, 1070, 156], z: [1000, 847, 402] },
    links: [['in', 'a', 52], ['a', 'b', 51, 0], ['a', 'e', 43], ['e', 'f', 30], ['f', 'd', 37], ['b', 'c', 93, 0.01], ['e', 'c', 74, 0], ['c', 'd', 66], ['c', 'y', 64], ['y', 'z', 48], ['d', 'y', 41]],
    bands: [['a', 0], ['d', 2], ['f', 3], ['c', 1], ['y', 4]],
    // 普請の帳面は石を上げた数が見える側。櫃は車輪の手前で開ける。
    notes: [s => s.at('e', -87, -16), s => s.at('y', -50, 23)], coffers: [['d', 3], ['b', 2], [s => s.at('e', 48, 93), 1]], dark: 0.71,
    spare: ['a', 'b', 'c', 'd', 'e', 'y'],
    set(s) {
      s.set(yard('TREADCRANE'), s.at('e', 87, -48)); s.set(yard('WALLNICHE'), s.at('y', 68, -64));
      for (const x of [-680, -250, 250, 675]) {
        for (const y of [-159, 156]) {
          s.set(yard('SHORING'), s.at('c', x, y), y > 0 ? Math.PI : 0);
          s.scatter(relic('wheel'), s.at('c', x + 47, y - 13));
        }
      }
      s.set(yard('SLUICE'), s.at('a', -93, 17)); s.set(yard('ASHLARS'), s.at('d', 75, 103));
      s.action('wage', s.at('d', -38, -58), '石工の家へ送る荷に賃金を戻す', remnant('wages'), { after: remnant('paid') });
      s.light(s.at('d', -21, -30), 127, [0.9, 0.65, 0.41], 47);
      for (const k of ['b', 'c', 'd']) {
        s.earth(k, G_SWAMP, 349); s.light(s.at(k, -67, 4), 337, [0.72, 0.81, 0.84], 95);
      }
    },
  },
  chapeldeep: {
    rooms: { in: [3430, 3210, 146], a: [2980, 2740, 151], b: [2390, 3110, 173], c: [2150, 2110, 338, 1183, 925], d: [1350, 2650, 151], e: [840, 1710, 164], y: [3030, 1600, 154], z: [1910, 798, 377] },
    links: [['in', 'a', 38], ['a', 'b', 44], ['a', 'c', 52], ['b', 'd', 29], ['b', 'c', 36], ['d', 'e', 43], ['d', 'c', 41], ['e', 'c', 50], ['a', 'y', 41], ['c', 'y', 40], ['c', 'z', 60, 0], ['e', 'z', 44, 0.09]],
    bands: [['c', 1], ['d', 2], ['e', 0], ['y', 4]], notes: ['a', s => s.at('b', 6, 31)], coffers: [['c', 3], ['e', 2], ['y', 2]], dark: 0.89,
    spare: ['a', 'b', 'c', 'e', 'y'],
    set(s) {
      // 当番表の表を入口側から読めるようにし、板の前を灯を運ぶ通り道にする。
      s.set(fen('roster'), s.at('b', -63, -69), -0.38);
      s.set(fen('roster'), s.at('b', 71, -84), 0.23);
      s.scatter(relic('candles'), s.at('b', -12, -24), -0.29);
      s.light(s.at('b', -12, -24), 174, [1, 0.58, 0.25]);
      s.rows('c', 'z', fen('vat'), 4, 221, 483);
      s.set(fen('wicks'), s.at('a', 64, -77));
      const pan = s.action('spark', s.at('c', 330, 281), '火皿を倒す', fen('rushlight'), {
        after: fen('rushlightDown'), unless: 'ash0',
      });
      s.light(pan, 276);
      const pools = [[309, 224], [163, 226], [38, 150], [77, 7], [201, -76], [273, -209], [-27, -98], [-93, -244], [-168, -30], [-302, -76], [-331, 51]];
      for (const [i, [x, y]] of pools.entries()) {
        const p = s.mark('oil' + i, s.at('c', x, y));
        s.scatter(relic('blackwater'), p, i);
        if (i % 3 === 1) s.scatter(fen('jarDown'), s.at('c', x + 14, y + 17));
      }
      s.earth('c', G_SWAMP, 398); s.well(s.at('c', -154, 139), 264);
      s.set(m('saltcasks'), s.at('e', -88, -51)); s.set(fen('jars'), s.at('y', 85, -51));
      for (const p of [s.at('e'), s.at('y')]) s.light(p, 276);
    },
  },
  valleydeep: {
    rooms: { in: [2150, 3540, 160], a: [2110, 2950, 178], b: [1320, 2790, 176], c: [2110, 2060, 211, 524, 1351], d: [2940, 2520, 149], e: [1340, 1540, 190], f: [3060, 1560, 212], y: [860, 980, 134], z: [2090, 774, 418] },
    links: [['in', 'a', 46], ['a', 'b', 34], ['a', 'c', 66, 0], ['a', 'd', 37], ['b', 'e', 26, 0.13], ['d', 'f', 31], ['e', 'y', 32], ['c', 'e', 38], ['c', 'f', 42], ['c', 'z', 52, 0]],
    bands: [['b', 1], ['d', 2], ['e', 0], ['f', 4]], notes: ['a', 'f'], coffers: [['y', 3], ['b', 2], [s => s.at('d', -53, 71), 2], ['f', 1]], dark: 0.86,
    spare: ['a', 'b', 'c', 'd', 'e', 'f', 'y'],
    set(s) {
      s.set(hall('DRUM'), s.at('a', -83, -74));
      for (let i = -3; i <= 3; i++) {
        const k = 184 - 6 * i * i;
        for (const v of [-1, 1]) s.set(hall('CHESTRIB'), s.at('c', k * v, 171 * i), v < 0 ? -1.57 : 1.57);
        s.scatter(relic('remains'), s.at('c', k * 0.41, 171 * i));
      }
      for (const k of ['b', 'f', 'e']) {
        s.set(hall('SPINE'), s.at(k, 96, -76)); s.light(s.at(k, -55, 0), 270, [0.87, 0.6, 0.48], 65);
      }
      s.set(hall('CHESTRIB'), s.at('d', 73, -44), -2.38);
      s.scatter(relic('remains'), s.at('d', 28, -16));
      s.set(hall('BIRDCAGE'), s.at('y', -45, -69));
      s.mark('breast', s.at('c'));
      s.earth('c', G_GRAVE, 638);
      s.light(s.at('c'), 443, [1, 0.32, 0.19], 94); s.light(s.at('a', 16, -63), 211);
    },
  },
  fortdeep: {
    rooms: { in: [810, 890, 157], a: [1510, 940, 166], b: [2690, 990, 151, 1146, 303], c: [1900, 1810, 188, 1216, 535], d: [860, 2040, 152], e: [3040, 1990, 154], f: [1540, 2540, 187], y: [2910, 2980, 146], z: [2090, 3290, 376] },
    links: [['in', 'a', 39], ['a', 'b', 48], ['a', 'c', 54, 0], ['a', 'd', 40], ['b', 'e', 33], ['d', 'c', 48], ['c', 'e', 55], ['c', 'f', 39], ['e', 'y', 31], ['f', 'z', 44], ['y', 'z', 43]],
    bands: [['a', 0], ['b', 2], ['d', 1], ['f', 3], ['y', 4]], notes: ['e', 'a'], coffers: [['b', 2], ['e', 3, 'prison'], ['d', 2]], dark: 0.85,
    spare: ['a', 'b', 'c', 'd', 'e', 'f'],
    set(s) {
      s.set(yard('KEYBOARD'), s.at('a', 39, -73));
      s.set(yard('WARDERDESK'), s.at('a', -69, 86));
      s.rows('b', 'a', yard('CAGE'), 5, 173, 117);
      const cells = [['halter', 'loose'], ['shielded', 'unlocked'], ['thirst', 'freed']] as const;
      for (const [j, x] of [-366, 0, 386].entries()) {
        const i = (j + (s.b.z.seed >>> 4)) % 3;
        const [shut, open] = cells[i];
        s.set(yard(i === 2 ? 'CAGE' : 'CELLBLOCK'), s.at('c', x, -164));
        s.set(yard('GRILLE'), s.at('c', x, 183), Math.PI);
        if (i !== 2) s.scatter(relic('blackwater'), s.at('c', x, -23), i);
        else s.scatter(relic('candles'), s.at('c', x + 36, 13), 0);
        s.action('cell' + i, s.at('c', x, -44), ['一番牢を開ける', '二番牢を開ける', '三番牢を開ける'][j],
          remnant(shut), { after: remnant(open), r: 43 });
        s.light(s.at('c', x, -9), 185, i === 2 ? [0.84, 0.66, 0.39] : [0.47, 0.71, 0.85], 57);
        if (i < 2) s.wake(s.at('c', x, -86), 'cell' + i, i ? 4 : 0);
      }
      s.rows('d', 'c', yard('CHAINPOST'), 3, 80, 101); s.set(f('tun'), s.at('e', -65, -47));
      s.set(yard('GATEHOUSE'), s.at('f', 62, -104));
      s.earth('c', G_SWAMP, 384);
    },
  },
  abbeydeep: {
    rooms: { in: [650, 2780, 145], a: [1210, 2470, 215], b: [1440, 1640, 142, 301, 851], c: [2040, 1710, 228, 507, 1204], d: [2670, 1680, 184, 352, 862], e: [2100, 2600, 169, 1510, 323], y: [3230, 2750, 151], z: [2060, 638, 405] },
    links: [['in', 'a', 49], ['a', 'e', 93], ['a', 'b', 45], ['b', 'c', 78], ['c', 'd', 74], ['d', 'e', 51], ['e', 'y', 42], ['e', 'c', 99, 0], ['b', 'z', 34], ['c', 'z', 74, 0], ['d', 'z', 39]],
    bands: [['b', 2], ['d', 3], ['y', 4]], notes: ['a', 'y'], coffers: [['b', 2], ['d', 2], ['y', 3]], dark: 0.84,
    spare: ['a', 'b', 'c', 'd', 'e', 'y'],
    set(s) {
      s.set(fen('lectern'), s.at('a', -81, -96));
      s.light(s.at('a', -53, -76), 234, [0.46, 0.83, 0.75], 67);
      s.set(fen('organ'), s.at('y', 61, -72)); s.set(fen('arch'), s.at('c', 0, -430));
      // 聖歌隊は向かい合わせ。中央に渡し舟と同じ水の帯を置くと、音が左右に返ることを読み取れない。
      for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
        const p = s.at('c', side * 164, i * 170);
        s.set(fen('stalls'), p, side * Math.PI / 2);
        s.light(s.at('c', side * 131, i * 170 + 21), 164, [0.59, 0.82, 0.7], 66);
        s.scatter(relic('candles'), s.at('c', side * 121, i * 170));
      }
      s.set(fen('lectern'), s.at('c', 64, -112), 0.36);
      s.set(fen('lectern'), s.at('c', -64, 98), Math.PI + 0.36);
      for (const k of ['b', 'd']) {
        s.rows(k, 'z', fen('pier'), 3, 212, 112); s.earth(k, G_SWAMP, 422);
        s.light(s.at(k), 306, [0.35, 0.82, 0.65], 83);
      }
      s.rows('e', 'a', fen('pews'), 6, 191, 124);
      s.earth('c', G_HOLY, 446);
      for (const side of [-1, 1]) s.ford(s.at('c', 171 * side), 61, 450, 6, 7);
      s.light(s.at('c', 13, -72), 233, [0.91, 0.69, 0.4], 63);
      s.wake('c', 'chord', 0); s.wake('e', 'chord', 1);
    },
  },
  inndeep: {
    rooms: { in: [760, 2930, 154], a: [1500, 2870, 195], b: [2390, 3070, 154], c: [1500, 2030, 159, 287, 1199], d: [3050, 2350, 226], e: [2910, 1310, 213], y: [1480, 1190, 183], z: [724, 937, 378] },
    links: [['in', 'a', 49], ['a', 'b', 49], ['a', 'c', 90, 0], ['c', 'y', 88, 0], ['b', 'd', 48], ['d', 'e', 36], ['e', 'y', 37], ['y', 'z', 41]],
    bands: [['b', 2], ['d', 3], ['e', 4], ['e', 1]], notes: ['a', 'd'], coffers: [['e', 2], ['b', 1], ['d', 3]], dark: 0.82,
    spare: ['a', 'c', 'd', 'e', 'y'],
    set(s) {
      for (const [id, to] of [['a', 'y'], ['y', 'a']]) {
        const east = id === 'a';
        // 渡し賃の台と、その手前に引き上げる荷を、どちらの岸でも係留杭の陰に置かない。
        s.set(fen('quay'), s.across(id, to, 92, 143));
        s.set(fen('mooring'), s.across(id, to, 124, -123));
        s.action(east ? 'pass' : 'back', s.across(id, to, 62), east ? '渡し舟を呼ぶ' : '向こう岸へ戻る', fen('toll'), { again: true });
        s.mark('pier' + id, s.across(id, to, 120));
        s.light(s.across(id, to, 74, -49), 197);
      }
      for (let i = -4; i < 5; i++) {
        const x = i % 2 ? -127 : 127;
        s.scatter(m('reeds'), s.at('c', x, 131 * i));
        if (Math.abs(i) % 3 === 0) s.set(fen('mooring'), s.at('c', -x, 131 * i));
      }
      s.set(m('sunkboat'), s.at('d', 73, -104)); s.set(fen('hulk'), s.at('e', -49, 79));
      s.ford(s.at('c'), 142, 652, 12, 4); s.well(s.at('c'), 297);
      s.light(s.at('c', -115, 36), 164, [1, 0.61, 0.23], 54);
      s.set(m('lamppole'), s.at('c', -109, 66));
      s.set(m('boatcoffin'), s.at('d', -110, 67)); s.set(m('lamppole'), s.at('y', 102, 71));
      s.wake('c', 'wade', 0);
    },
  },
  treedeep: {
    rooms: { in: [3200, 3380, 162], a: [2510, 3070, 207], b: [1420, 3090, 214], c: [2090, 2030, 287], d: [3010, 1980, 197], e: [1230, 2160, 197], f: [2190, 1210, 145], y: [3140, 920, 158], z: [1030, 930, 408] },
    links: [['in', 'a', 46], ['a', 'b', 52], ['a', 'c', 41], ['b', 'e', 46], ['b', 'c', 40], ['e', 'c', 69], ['d', 'a', 46], ['c', 'd', 61], ['c', 'f', 39], ['d', 'y', 32], ['f', 'y', 44], ['e', 'z', 33], ['f', 'z', 48]],
    bands: [['a', 0], ['d', 3], ['f', 1], ['y', 2]], notes: ['a', 'y'], coffers: [['e', 3, 'sheep'], ['f', 1], ['d', 2]], dark: 0.87,
    spare: ['a', 'b', 'c', 'd', 'e', 'f'],
    set(s) {
      for (const [i, k] of ['b', 'c', 'e'].entries()) {
        const p = s.action('shell' + i, k, '殻に耳を当てる', fen('clutch'), { unless: 'hatch' + i, again: true, after: fen('clutchDown') });
        s.mark('brood' + i, p);
        s.wake(k, 'hatch' + i, i === 1 ? 4 : 0);
        s.set(fen('taproot'), s.at(k, -108, -98)); s.set(m('mushlog'), s.at(k, 99, 57));
        s.set(fen('nest'), s.at(k, 71, -69)); s.scatter(fen('clutchDown'), s.at(k, -68, 51));
        s.earth(k, G_SWAMP);
        s.light(p, 203, [0.61, 0.72, 0.32], 68);
      }
      s.set(m('holestone'), s.at('a', -64, 98)); s.set(fen('ropes'), s.at('a', 91, -71));
      s.rows('d', 'y', fen('cocoon'), 2, 151, 101);
      s.set(fen('rootarch'), s.at('f', 73, -68));
    },
  },
  quarrydeep: {
    rooms: { in: [3270, 920, 154], a: [2980, 1610, 201], b: [2960, 2640, 172, 340, 892], c: [2180, 2200, 245, 580, 784], d: [2010, 1200, 187], e: [1380, 1730, 160], f: [1270, 2490, 147], y: [1000, 1050, 154], z: [1760, 3280, 397] },
    links: [['in', 'a', 56], ['a', 'c', 44], ['a', 'b', 35], ['a', 'd', 59], ['b', 'c', 28], ['d', 'e', 46], ['e', 'y', 39], ['e', 'f', 30], ['c', 'f', 35], ['b', 'z', 32], ['c', 'z', 61, 0.09], ['f', 'z', 39]],
    bands: [['b', 3], ['c', 2], ['f', 0], ['y', 4]], notes: ['a', 'e'], coffers: [['y', 3], ['b', 2], ['f', 1]], dark: 0.81,
    spare: ['a', 'b', 'c', 'd', 'f'],
    set(s) {
      s.set(hall('STAIR'), s.at('a', 83, -91)); s.rows('b', 'a', h('pitprops'), 3, 224, 111);
      s.set(hall('CART'), s.at('c', -91, 156), Math.PI * 0.32); s.set(hall('LADDERS'), s.at('c', 164, -174));
      const face = s.action('mine', s.at('c', -103, -102), 'つるはしで岩を割る', remnant('seam'), { again: true, unless: 'vein', after: remnant('cleft') });
      const cache = s.mark('behind', { x: face.x, y: face.y + 29 });
      s.b.chest(cache, 3, { when: 'exposed', id: 'inrock' });
      s.b.clear.push({ ...cache, r: 37 });
      s.light({ x: face.x - 38, y: face.y + 27 }, 183, [1, 0.68, 0.33], 51);
      s.earth('c', G_ROCK, 441);
      for (const [id, x, y] of [['c', 120, 218], ['c', 87, -212], ['d', -96, 38], ['b', 13, -97], ['f', 91, -77]] as const) {
        s.set(h('oretub'), s.at(id, x, y)); s.light(s.at(id, x - 34, y + 29), 216, [0.96, 0.66, 0.21]);
      }
      s.wake('c', 'crack', 1);
    },
  },
  towerdeep: {
    rooms: { in: [840, 2670, 148], a: [1290, 2180, 198], b: [1540, 1210, 179], c: [2140, 2090, 514], d: [2450, 1260, 183], e: [1690, 3100, 197], f: [2610, 2960, 163], y: [840, 1150, 131], z: [3290, 2120, 406] },
    links: [['in', 'a', 41], ['a', 'b', 36], ['a', 'c', 53], ['a', 'e', 40], ['b', 'y', 38], ['b', 'd', 46, 0.07], ['e', 'c', 44], ['d', 'c', 29], ['e', 'f', 39], ['f', 'z', 28], ['c', 'z', 63, 0], ['d', 'z', 37]],
    bands: [['b', 3], ['d', 2], ['e', 1], ['f', 4]], notes: ['a', 'b'], coffers: [['c', 3], ['y', 3], ['d', 2], ['f', 1]], dark: 0.97,
    spare: ['a', 'b', 'c', 'd', 'e', 'y'],
    set(s) {
      s.set(hall('SPOIL'), s.at('e', -106, 85)); s.set(hall('GAZERS'), s.at('a', -69, -55)); s.set(hall('GAZER'), s.at('d', 102, -68));
      s.set(hall('METEOR'), s.at('c'));
      s.mark('mass', s.at('c', 0, 41));
      for (let i = 0; i < 19; i++) {
        const a = i * 2.4, d = 92 + i * 19;
        const p = s.at('c', Math.cos(a) * d, Math.sin(a) * d);
        s.set(hall(i % 4 ? 'SHARD_DOWN' : 'SHARD'), p, a);
        if (i % 4 === 0) s.light(p, 144, [0.34, 0.72, 0.88], 54);
      }
      s.earth('c', G_HOLY, 354);
      s.action('cover', s.at('b', 53, -72), '蝋の耳栓で耳を塞ぐ', remnant('plugs'), { after: remnant('empty') });
      s.light(s.at('b', 30, -61), 126, [1, 0.66, 0.48], 39);
      s.light(s.at('c'), 426, [0.51, 0.66, 1], 82); s.well(s.at('a'), 194);
      s.wake('c', 'callstar', 0);
    },
  },
  manordeep: {
    rooms: { in: [2720, 880, 147], a: [2780, 1540, 178, 871, 334], b: [3000, 2650, 161], c: [2020, 2230, 181, 868, 524], d: [2260, 3100, 207], e: [1410, 2740, 138], f: [1470, 1430, 144], y: [1680, 820, 166], z: [810, 2080, 386] },
    links: [['in', 'a', 36, 0], ['a', 'c', 41], ['a', 'b', 45], ['b', 'c', 28], ['b', 'd', 52], ['d', 'e', 32], ['a', 'f', 38], ['f', 'y', 35], ['f', 'c', 41], ['d', 'c', 38], ['c', 'z', 43, 0], ['e', 'z', 40]],
    bands: [['b', 2], ['e', 3], ['y', 4]], notes: ['a', 'd'], coffers: [['y', 3], ['e', 2], ['c', 3, 'bed']], dark: 0.89,
    spare: ['a', 'b', 'c', 'd', 'e', 'f'],
    set(s) {
      const door = s.at('a', 212, -74);
      s.b.z.marks.set('nurseryDoor', door);
      s.light(s.at('a', 96, -59), 305, [0.48, 0.55, 0.68], 101);
      s.set(hall('DOOR'), door); s.set(hall('PILLAR'), s.at('a', -227, 90));
      for (const i of [-1, 0, 1]) {
        s.set(hall('BED'), s.at('c', 243 * i, -146));
        s.scatter(relic('flowers'), s.at('c', 243 * i, -82));
        s.light(s.at('c', 243 * i - 17, -135), 138, [0.55, 0.68, 0.77], 78);
      }
      s.set(hall('SCREEN'), s.at('c', 307, 124)); s.set(hall('CRADLE'), s.at('c', -263, 136));
      s.mark('horse', s.at('c', 82, 76)); s.mark('stable', s.at('c', -196, -62));
      s.scatter(relic('bouquet'), s.at('c', -184, -51));
      s.wake('c', 'noise', 1);
      for (const k of ['d', 'e', 'f', 'b']) {
        s.set(h('burntgate'), s.at(k, 87, -52));
        s.scatter(relic('ashbed'), s.at(k, 45, -13)); s.earth(k, G_WASTE);
        s.light(s.at(k, 82, -66), 232, [0.99, 0.31, 0.16]);
      }
    },
  },
  cryptdeep: {
    rooms: { in: [3400, 1930, 166], a: [2760, 1930, 212], c: [2100, 1930, 224, 521, 1165], d: [2700, 1010, 171], f: [2640, 2960, 191], h: [1720, 3080, 195], y: [1550, 940, 144], z: [840, 1810, 419] },
    links: [['in', 'a', 55], ['a', 'd', 51], ['a', 'f', 35], ['d', 'c', 38], ['a', 'c', 89, 0], ['f', 'c', 39], ['d', 'y', 43], ['c', 'h', 39, 0], ['f', 'h', 45], ['c', 'z', 76, 0], ['h', 'z', 38], ['y', 'z', 32]],
    bands: [['d', 2], ['f', 3], ['h', 1], ['y', 4]], notes: ['a', 'h'], coffers: [['f', 2], ['h', 2], ['y', 3], [s => s.at('c', 17, 201), 3, 'record']], dark: 0.91,
    spare: ['a', 'c', 'd', 'f', 'h', 'y'],
    set(s) {
      s.set(c('lotbox'), s.at('a', -81, -79));
      // 名を写す碑と通路の手前では石が倒れている。左右どちらから下りても札の一画と足元を見せる。
      const face = s.b.dir('c', 'h') - Math.PI / 2, sample = s.at('c', 83, -107);
      const u = Math.cos(CAM_BASE), v = Math.sin(CAM_BASE);
      for (const side of [-1, 1]) for (let i = -3; i <= 3; i++) {
        const p = s.across('c', 'h', i * 148, 151 * side);
        const inFront = [s.at('c'), sample].some(t => {
          const x = p.x - t.x, y = p.y - t.y, d = x * v + y * u;
          return d > -24 && d < 304 && Math.abs(x * u - y * v) < 86;
        });
        const broken = inFront || Math.abs(i) === 3 && side * i < 0;
        s.set(remnant(broken ? 'stoneDust' : 'hollowStone'), p, face + (side === 1 ? Math.PI : 0));
      }
      s.set(c('sentry'), s.at('c', -82, -168));
      s.action('print', sample, '削りかけの名を炭で写す', remnant('tablet'), { after: remnant('rubbing') });
      s.light(s.at('c', 102, -72), 139, [0.92, 0.84, 0.71], 52);
      for (const k of ['d', 'h']) {
        s.rows(k, 'c', c('coffins'), 2, 126, 120);
        s.scatter(relic('candles'), s.at(k, -61, 31)); s.light(s.at(k, -59, 32), 199);
      }
      s.set(c('loom'), s.at('f', 108, -61)); s.set(c('confess'), s.at('y', 42, -73));
      s.wake('c', 'warrant', 0);
      s.light(s.at('c', 0, -71), 326, [0.52, 0.56, 0.67], 94);
      s.well(s.at('a'), 161);
    },
  },
};
