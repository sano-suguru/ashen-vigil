// 主の間からさらに下りる。入口を守った者が何を運び、何を隠したかで、階段までの動線を決める。
import { type Plan, type ObjectAt, city as c, field as f, marsh as m, high as h, relic, remnant } from './plan';
import { FIELDHOLD } from '../../land/fieldhold';
import { MARSHHOLD } from '../../land/marshhold';
import { HIGHHOLD } from '../../land/highhold';
import { G_BATTLE, G_SWAMP, G_GRAVE, G_ROCK, G_WASTE, G_HOLY } from '../site';

const yard = (k: keyof typeof FIELDHOLD): ObjectAt => ['fieldhold', FIELDHOLD[k]];
const fen = (k: keyof typeof MARSHHOLD): ObjectAt => ['marshhold', MARSHHOLD[k]];
const hall = (k: keyof typeof HIGHHOLD): ObjectAt => ['highhold', HIGHHOLD[k]];

export const STAIRS: Record<string, Plan> = {
  gallowsmid: {
    rooms: { in: [2130, 3420, 160], a: [2120, 2890, 172], b: [1270, 2080, 149, 290, 1100], c: [2120, 2050, 193], d: [2970, 2130, 175, 312, 1150], e: [1410, 1200, 167], y: [2910, 1180, 149], z: [2170, 950, 224] },
    links: [['in', 'a', 41], ['a', 'b', 29], ['a', 'c', 57, 0], ['a', 'd', 33], ['c', 'z', 43], ['b', 'e', 38], ['e', 'z', 29], ['d', 'y', 41], ['y', 'z', 30]],
    bands: [['d', 3], ['e', 1]], notes: ['a', 'c'], coffers: [['b', 2], ['d', 1], ['c', 3]], dark: 0.86,
    stair: '', holder: 'c', wake: 'pit', spare: ['a', 'b', 'c', 'd', 'z'],
    set(s) {
      s.rows('b', 'e', f('skullcrates'), 6, 162, 101);
      s.rows('d', 'y', c('wrapped'), 7, 139, 108);
      s.set(yard('DIGHOLE'), s.at('c', -69, -61));
      s.set(yard('EARTHPIER'), s.at('a', 113, 41));
      s.set(yard('HANKRACK'), s.at('z', -119, -63));
      s.mark('edge', s.between('a', 'c', 0.66));
      s.mark('lip', s.between('c', 'z', 0.29));
      s.wake('a', 'pit', 0); s.wake('z', 'pit', 2);
      s.earth('c', G_GRAVE);
      s.scatter(relic('spear'), s.at('c', 76, -78));
      s.well(s.at('c'), 193);
      s.light(s.at('z', 64, -81), 206);
    },
  },
  fortmid: {
    rooms: { in: [1000, 3360, 161], a: [990, 2670, 174, 377, 726], b: [2070, 2690, 161, 1300, 324], c: [3050, 2640, 212], d: [1950, 1780, 182, 813, 369], e: [3020, 1640, 174, 376, 800], y: [1140, 1660, 165], z: [2400, 920, 229, 811, 411] },
    links: [['in', 'a', 39], ['a', 'b', 46, 0], ['b', 'c', 47, 0], ['b', 'd', 62, 0.02], ['a', 'y', 31], ['d', 'e', 37], ['c', 'e', 43], ['e', 'z', 43], ['d', 'z', 35]],
    bands: [['b', 1], ['e', 2], ['d', 0]], notes: ['a', 'd'], coffers: [['e', 2], [s => s.at('y', -78, 58), 3], ['b', 1]], dark: 0.78,
    stair: 'drained', holder: 'c', spare: ['a', 'b', 'c', 'd', 'e', 'y', 'z'],
    set(s) {
      s.rows('a', 'in', yard('CAGE'), 3, 183, 126);
      s.rows('b', 'a', yard('CELLBLOCK'), 4, 287, 124);
      s.rows('d', 'e', yard('CHAINPOST'), 5, 137, 131);
      s.rows('e', 'c', yard('GRILLE'), 3, 166, 131);
      s.set(yard('WARDERDESK'), s.at('c', 95, -111));
      s.set(yard('CHAINPOST'), s.at('y', 86, -76));
      s.action('plug', 'y', '鎖を水路へ送り込む', yard('WINDLASS'), { unless: 'drained', after: yard('WINDLASS_DOWN'), other: true });
      s.light(s.at('y', -18, 16), 142, [0.59, 0.78, 0.81], 44);
      s.set(yard('SLUICE'), s.at('z', 148, -11));
      for (const id of ['a', 'b', 'd', 'e', 'z']) {
        s.earth(id, G_SWAMP, 344); s.light(s.at(id, 93, -28), 313, [0.37, 0.66, 0.77], 71);
        s.scatter(relic('blackwater'), s.at(id, 15, 24));
      }
      s.mark('reach', s.at('z', 21, 27));
    },
  },
  swordsmid: {
    rooms: { in: [740, 1820, 162], a: [1450, 1680, 205], b: [1460, 920, 153], c: [2160, 1940, 242, 540, 733], d: [1560, 2610, 204], e: [2720, 1140, 208], y: [2900, 2750, 172], z: [3270, 1870, 240] },
    links: [['in', 'a', 57], ['a', 'b', 47], ['a', 'd', 52], ['a', 'c', 39], ['d', 'c', 66], ['c', 'e', 60], ['b', 'e', 27], ['e', 'z', 39], ['d', 'y', 38], ['c', 'y', 30], ['y', 'z', 38]],
    bands: [['b', 3], ['d', 0], ['e', 1], ['y', 2]], notes: ['a', 'c'], coffers: [['b', 2], ['e', 2], ['y', 3]], dark: 0.75,
    holder: 'c', spare: ['a', 'c', 'd', 'e'],
    set(s) {
      s.earth('c', G_BATTLE);
      s.rows('c', 'e', yard('SWORDTUFT'), 4, 103, 178);
      s.set(yard('STANDARD'), s.at('e', 88, -38)); s.set(yard('STANDARD'), s.at('d', 88, 53), Math.PI);
      s.set(yard('HELMCAIRN'), s.at('a', 94, 50));
      s.b.graves(s.b.stage('d'), 5, 4, 0.1, 0.12); s.b.graves(s.b.stage('e'), 3, 3, 0.43, 0.27);
      s.action('seam', s.at('c', -96, 109), '軍旗の縫い目を切る', remnant('joined'), { after: remnant('divided') });
      s.well(s.at('c'), 324);
    },
  },
  bridgemid: {
    rooms: { in: [3380, 760, 166], a: [2820, 1170, 179], b: [3130, 2060, 154], c: [2160, 2060, 246, 1216, 405], d: [1130, 2040, 141], e: [1380, 1260, 148], y: [2980, 2890, 119], z: [1910, 3010, 234] },
    links: [['in', 'a', 47], ['a', 'b', 52], ['a', 'e', 34, 0.04], ['b', 'c', 69, 0], ['e', 'd', 37], ['d', 'c', 53, 0], ['c', 'z', 44], ['b', 'y', 34]],
    bands: [['b', 0], ['d', 0], ['y', 2]], notes: ['a', 'e'], coffers: [['y', 2], ['d', 2], ['z', 3]],
    dark: 0.68, holder: 'c', spare: ['b', 'c', 'd', 'y', 'z'],
    set(s) {
      // 樽を詰める場所は火薬から離れた袋小路。口を外へ向けて寝かせる。
      s.set(f('tun'), s.at('y', -43, -51), 0.49);
      s.scatter(relic('wheel'), s.at('y', 24, -63));
      s.rows('c', 'b', yard('PARAPET'), 5, 175, 142);
      s.set(yard('BEACON'), s.at('b', 43, -65)); s.set(yard('BEACON'), s.at('d', 79, -52));
      s.action('oil', s.at('c', 247, 55), '松明を火薬樽に当てる', yard('KEGS'), { after: yard('KEGS_BLOWN') });
      s.light(s.at('c', 221, 71), 136, [1, 0.63, 0.4], 49);
      s.set(yard('GATEHOUSE'), s.at('z', -125, -93));
      for (const id of ['b', 'c', 'd']) s.light(s.at(id, 0, -53), 287, [1, 0.52, 0.3]);
    },
  },
  abbeymid: {
    rooms: { in: [2130, 3570, 168], a: [2300, 2860, 186, 1350, 322], b: [1380, 2280, 183, 328, 1280], c: [2170, 1850, 214, 1105, 318], d: [2970, 2170, 185, 339, 1330], y: [3160, 1160, 156], z: [1380, 1080, 251] },
    links: [['in', 'a', 57], ['a', 'b', 48], ['b', 'c', 52, 0.02], ['c', 'd', 46], ['d', 'a', 48], ['d', 'y', 39], ['b', 'z', 35], ['c', 'z', 42]],
    bands: [['d', 1], ['c', 0], ['b', 2]], notes: ['a', 'y'], coffers: [['b', 1], ['d', 1], ['y', 2], ['z', 3]], dark: 0.69,
    stair: '', holder: 'c', spare: ['a', 'b', 'c', 'd', 'y', 'z'],
    set(s) {
      s.rows('a', 'c', ['colonnade', 1], 2, 216, 511);
      s.set(fen('lectern'), s.at('a', 131, -44));
      s.rows('b', 'z', fen('pier'), 6, 193, 119);
      s.rows('c', 'd', fen('pews'), 5, 182, 115);
      s.rows('d', 'y', fen('stalls'), 5, 212, 117);
      const wax = s.action('wax', s.at('a', -176, -41), '蝋で耳を塞ぐ', m('waxstump'), { after: true });
      // 右廊の突き当たり。声のする水溜まりの前で耳を開ける。根柱の陰には台を置かない。
      s.earth('y', G_SWAMP, 142);
      const pool = s.at('y', 0, -61);
      s.ford(pool, 72, 35, 8); s.well(pool, 167);
      s.set(fen('lecternDown'), s.at('y', -101, -27), -0.41);
      s.set(fen('stalls'), s.at('y', 113, -37), 1.48);
      const bare = s.action('bare', s.at('y', 0, 26), '耳から蝋を外す', m('waxstump'), { when: 'wax', before: true, after: true });
      for (const p of [wax, bare]) s.light({ x: p.x, y: p.y + 9 }, 107, [1, 0.86, 0.59], 22);
      s.set(fen('arch'), s.at('z', -91, -95)); s.well(s.at('z'), 279);
      for (const id of ['b', 'c', 'd']) {
        s.earth(id, G_SWAMP, 455);
        s.light(s.at(id), 253, [0.37, 0.72, 0.62], 64);
      }
    },
  },
  innmid: {
    rooms: { in: [3390, 3090, 158], a: [2800, 2630, 202], b: [2110, 2630, 153, 1010, 337], c: [1440, 1980, 164, 285, 1280], d: [2220, 1320, 157, 1154, 343], e: [2940, 1480, 161], y: [840, 1450, 122], z: [2660, 2040, 192, 441, 326] },
    links: [['in', 'a', 46], ['a', 'b', 53, 0.01], ['b', 'c', 43], ['c', 'd', 34], ['c', 'y', 29], ['d', 'e', 42], ['e', 'z', 41], ['a', 'z', 39, 0]],
    bands: [['c', 2], ['d', 0]], notes: ['a', 'z'], coffers: [['e', 1], [s => s.at('y', -58, 39), 2], ['z', 2]],
    stair: 'eleventh', holder: 'a', wake: 'bill', dark: 0.88, spare: ['a', 'b', 'c', 'd', 'y', 'z'],
    set(s) {
      s.set(fen('counter'), s.at('a', -95, -75));
      s.action('sign', 'a', '十一人目の欄に署名する', remnant('codex'), { unless: 'eleventh', after: remnant('sealed'), other: true });
      s.light(s.at('a', -22, 18), 111, [1, 0.7, 0.43], 36);
      const bed = s.action('lift', 'z', '寝台をずらす', fen('bedstead'), { when: 'sign', unless: 'eleventh', before: true });
      const [kind, variant] = remnant('underbed');
      s.b.z.decor.push({ kind, variant, x: bed.x, y: bed.y, r: 0, rot: 0, flat: 73 });
      const corner = s.at('z', -104, 7);
      s.mark('tucked', corner); s.b.clear.push({ ...corner, r: 49 });
      s.light(s.at('z', -56, 24), 203, [1, 0.79, 0.47], 53);
      s.scatter(relic('candles'), s.at('y', -14, 48));
      s.action('hook', s.at('y', 24, 0), '裏から閂を押し込む', fen('door'), { unless: 'eleventh', after: true });
      s.light(s.at('y', 9, 21), 121, [0.39, 0.66, 0.87], 42);
      for (const k of ['b', 'd']) {
        for (const i of [-2, -1, 0, 1, 2]) {
          s.set(fen('bedstead'), s.at(k, i * 177, -101), Math.PI / 2);
          s.scatter(relic('candles'), s.at(k, i * 177, -55));
        }
        s.light(s.at(k, 17, -55), 248, [0.96, 0.65, 0.41]);
      }
      s.rows('c', 'a', m('saltcasks'), 2, 85, 72);
      s.set(fen('stair'), s.at('z', 106, -79));
    },
  },
  treemid: {
    rooms: { in: [710, 1650, 152], a: [1320, 1720, 273], b: [2040, 910, 149], c: [2320, 1620, 227], d: [1780, 2440, 195], e: [2930, 2130, 169], y: [2280, 3180, 138], z: [3370, 1380, 232] },
    links: [['in', 'a', 52], ['a', 'b', 32], ['a', 'c', 69], ['a', 'd', 63], ['d', 'y', 30], ['c', 'e', 43], ['b', 'z', 45, 0.15], ['e', 'z', 34], ['y', 'e', 29]],
    bands: [['a', 0], ['b', 1], ['c', 2], ['d', 3]], notes: ['a', 'e'], coffers: [['c', 2], ['d', 1], ['y', 2], ['z', 2]],
    stair: '', holder: 'e', dark: 0.79, spare: ['a', 'c', 'd', 'e', 'z'],
    set(s) {
      for (const [i, id] of ['a', 'c', 'e'].entries()) {
        s.set(fen('rootarch'), s.at(id, -95, -76));
        if (i !== 2) s.set(fen('cocoon'), s.at(id, -47, 109));
        s.scatter(relic('remains'), s.at(id, 85, 41));
        const [job, before, after] = ([
          ['重い枝を切り落とす', 'tie', 'frayed'],
          ['しなった枝を縛る縄を切る', 'bent', 'released'],
          ['端のゆるい結び目を解く', 'permit', 'unfolded'],
        ] as const)[i];
        s.action('knot' + i, s.at(id, 81, -12), job, remnant(before), { after: remnant(after) });
        s.light(s.at(id, 57, 19), 171, [0.89, 0.91, 0.63], 51);
      }
      s.set(fen('taproot'), s.at('z', 87, -85));
      s.set(m('stiltroot'), s.at('d', -60, 93)); s.set(m('ragtree'), s.at('d', -106, -86));
    },
  },
  chapelmid: {
    rooms: { in: [780, 950, 160], a: [1450, 950, 158, 473, 323], b: [1450, 1800, 201, 432, 760], c: [2360, 1810, 163, 1100, 332], d: [3130, 1860, 174, 326, 780], e: [2750, 2680, 161], y: [2970, 940, 154], z: [1650, 2830, 251, 495, 489] },
    links: [['in', 'a', 62], ['a', 'b', 40, 0], ['b', 'c', 33, 0], ['c', 'd', 35, 0], ['d', 'e', 48], ['d', 'y', 32], ['b', 'z', 43], ['e', 'z', 46], ['a', 'y', 29]],
    bands: [['d', 0], ['e', 3], ['b', 1]], notes: ['a', 'y'], coffers: [['d', 1], ['y', 2], ['z', 3]], dark: 0.96,
    stair: '', holder: 'y', wake: 'five', spare: ['a', 'b', 'c', 'y', 'z'],
    set(s) {
      s.rows('b', 'a', fen('bedstead'), 2, 237, 146);
      s.rows('c', 'd', fen('wicks'), 4, 206, 129);
      s.set(fen('stools'), s.at('y', -60, -55));
      for (const [i, id] of ['a', 'b', 'c', 'd', 'y'].entries()) {
        const p = s.action('wick' + i, id, '第' + (i + 1) + '灯の火を消す', fen('rushlight'), { after: fen('rushlightDown') });
        s.light(p, 219, [1, 0.65, 0.29]);
      }
      s.set(fen('lampaltar'), s.at('z', 134, -100)); s.light(s.at('z', 134, -89), 247);
    },
  },
  quarrymid: {
    rooms: { in: [3330, 3220, 154], a: [2850, 2940, 168], b: [2400, 2940, 156], c: [2400, 2010, 160, 267, 1360], d: [1830, 2410, 155], e: [2900, 1570, 135], y: [1310, 1560, 169], z: [2400, 940, 266] },
    links: [['in', 'a', 51], ['a', 'b', 55, 0], ['b', 'c', 51, 0], ['c', 'z', 64, 0], ['b', 'd', 28], ['c', 'd', 34], ['c', 'e', 34], ['d', 'y', 39]],
    bands: [['a', 2], ['d', 0], ['e', 3], ['y', 1]], notes: ['a', 'y'], coffers: [['e', 2], ['d', 1], ['y', 3]],
    stair: '', holder: 'c', dark: 0.68, spare: ['b', 'c', 'e', 'y', 'z'],
    set(s) {
      s.set(h('pitframe'), s.at('b', 113, -43), Math.PI / 2);
      s.rows('c', 'z', hall('PROP'), 7, 177, 114);
      for (const side of [-1, 1]) for (let i = -8; i <= 8; i++) s.scatter(relic('charbeam'), s.across('c', 'z', 115 * i, side * 49), Math.PI / 2);
      s.earth('c', G_ROCK, 618);
      s.action('brake', s.at('z', 156, -42), '滑車に杭を噛ませる', h('winch'), { after: h('braked') });
      s.light(s.at('z', 156, 0), 159, [0.97, 0.71, 0.42], 59);
      s.set(hall('DERRICK'), s.at('z', -153, 35));
      // 坂から分かれる小さな採掘面。脇穴まで坑口の支柱を立てると選鉱桶も櫃も隠れる。
      s.set(h('oretub'), s.at('e', -58, -53), -0.54);
      s.scatter(relic('emptysack'), s.at('e', -21, -73), 0.43);
      // もう一方は背負い子から橇に石を移す所。
      s.set(h('quarryblock'), s.at('y', -82, -67), 0.39);
      s.set(h('oresled'), s.at('y', 54, -94), -0.21);
      s.scatter(relic('emptysack'), s.at('y', 90, -48), -0.66);
      s.light(s.at('y', -13, -68), 207, [0.89, 0.71, 0.53], 69);
      s.light(s.at('c'), 376, [0.81, 0.69, 0.55], 63); s.well(s.at('z'), 283);
    },
  },
  valleymid: {
    rooms: { in: [3430, 2620, 166], a: [2780, 2460, 177], b: [2170, 3110, 177], c: [2010, 2040, 283], d: [1330, 2590, 176], e: [2510, 1310, 158], y: [930, 1850, 132], z: [1510, 930, 248] },
    links: [['in', 'a', 39], ['a', 'b', 60], ['a', 'c', 76], ['b', 'd', 47], ['d', 'y', 39], ['d', 'c', 81], ['e', 'a', 56], ['c', 'e', 49], ['c', 'z', 39], ['y', 'z', 26]],
    bands: [['a', 3], ['b', 0], ['d', 1], ['e', 2]], notes: ['a', 'b'], coffers: [['y', 3], ['e', 2], ['z', 2]], holder: 'c', dark: 0.84,
    spare: ['b', 'c', 'd', 'e', 'z'],
    set(s) {
      for (const k of ['b', 'd', 'e']) {
        s.rows(k, 'c', hall('BUNDLE'), 2, 152, 101);
        s.light(s.at(k, 0, -56), 216, [0.68, 0.64, 0.42], 54);
      }
      s.set(hall('TAGS'), s.at('c', 14, -144)); s.set(hall('HAND'), s.at('c', -166, 36));
      s.set(hall('RIB'), s.at('z', -99, -63)); s.well(s.at('c'), 390);
      s.mark('spine', s.at('c')); s.earth('c', G_GRAVE);
    },
  },
  towermid: {
    // 外周の閲覧室と、星図を透かすために端まで見通せる内側の回廊。
    rooms: { in: [3090, 3350, 167], a: [2410, 3040, 174, 528, 328], b: [1310, 2590, 178, 390, 996], c: [2050, 2040, 279], d: [3010, 2040, 183, 625, 372], e: [1310, 1410, 226], y: [2260, 810, 164, 834, 318], z: [3370, 1260, 244] },
    links: [['in', 'a', 44, 0], ['a', 'b', 57], ['b', 'e', 56, 0], ['e', 'y', 35], ['y', 'z', 39], ['a', 'c', 48], ['c', 'd', 77, 0], ['d', 'z', 41], ['b', 'c', 33]],
    bands: [['b', 2], ['d', 0], ['e', 3]], notes: ['a', s => s.across('d', 'c', 91, 59)],
    coffers: [['y', 2], ['e', 2], [s => s.across('c', 'd', 153, -35), 3, 'sky']],
    stair: '', dark: 0.94, holder: 'e', spare: ['a', 'b', 'c', 'd', 'e', 'y', 'z'],
    set(s) {
      s.rows('b', 'e', hall('SHELF'), 6, 151, 137);
      s.rows('y', 'e', hall('SHELF'), 2, 152, 92);
      s.set(hall('SCOPE'), s.at('a', 153, -27), s.b.dir('a', 'c') - Math.PI / 2);
      for (let i = 1; i < 9; i++) {
        const a = s.b.dir('e', 'b') + i * Math.PI / 5;
        if (Math.cos(a - s.b.dir('e', 'y')) > 0.88) continue;
        s.set(hall('SHELF'), s.b.off('e', a, 162), a + Math.PI / 2);
      }
      s.set(hall('TABLE'), s.at('e', -48, 40), -0.17);
      s.set(hall('CHAIRS'), s.at('e', -48, 93), 0.12);
      s.scatter(relic('candles'), s.at('e', -62, -8));
      s.light(s.at('e', -62, -8), 216);
      s.set(hall('VAULT'), s.across('c', 'd', -139, -99));
      s.action('aim', 'c', '鏡の光を青い花へ向ける', hall('LENS'), { again: true, unless: 'sky', after: true });
      const p = s.mark('star', s.across('c', 'd', 153));
      s.scatter(relic('starflower'), p); s.light(p, 108, [0.49, 0.73, 1], 58);
      s.well(s.at('c'), 242);
      for (const v of [-1, 1]) s.set(h('armillary'), s.across('d', 'c', -103, 102 * v));
      s.light(s.across('d', 'c', 90, 59), 134, [0.65, 0.76, 1], 62);
      s.set(hall('ORRERY'), s.at('z', -141, 90)); s.well(s.at('z'), 318);
      s.earth('c', G_HOLY, 169);
    },
  },
  manormid: {
    rooms: { in: [800, 2900, 159], a: [810, 2210, 201], b: [1530, 1440, 181, 811, 315], c: [2270, 1440, 243, 573, 622], d: [2210, 2440, 182, 1060, 345], e: [3030, 2540, 168], y: [3180, 1370, 138], z: [1430, 3090, 218] },
    links: [['in', 'a', 46], ['a', 'b', 32], ['b', 'c', 59, 0], ['c', 'd', 89, 0], ['a', 'd', 47], ['c', 'y', 37], ['y', 'e', 34], ['d', 'e', 48], ['d', 'z', 52]],
    bands: [['a', 1], ['c', 0], ['d', 2], ['e', 3]], notes: ['b', s => s.at('e', 83, 47)], coffers: [['y', 2], ['a', 1], [s => s.at('z', 76, 53), 3]],
    stair: '', holder: 'd', dark: 0.78, spare: ['a', 'b', 'c', 'd', 'e'],
    set(s) {
      s.set(h('greatoven'), s.at('c', 37, -165)); s.set(hall('HEARTH'), s.at('a', -64, -118));
      s.rows('c', 'd', hall('TABLE'), 3, 154, 162); s.rows('b', 'c', h('lyejars'), 4, 176, 103);
      s.rows('d', 'e', hall('CHAIRS'), 6, 160, 121);
      s.action('platter', 'c', '四十皿目の肉を運ぶ', remnant('roast'), { after: remnant('carved') });
      s.set(hall('CHAIRS'), s.at('e', -84, -91));
      s.action('serve', 'e', '裏口に肉を置く', remnant('hatchway'), { when: 'platter', before: true, after: remnant('accepting') });
      s.light(s.at('e', 14, 25), 162, [0.93, 0.69, 0.47], 36);
      s.earth('d', G_WASTE, 427); s.light(s.at('c', 26, -149), 369, [1, 0.38, 0.17]);
      s.light(s.at('a', -58, -71), 218);
    },
  },
  cryptmid: {
    rooms: { in: [3440, 700, 162], a: [2860, 1090, 181], b: [2140, 1080, 200, 880, 366], c: [1450, 1760, 247, 744, 449], d: [2720, 1980, 172], e: [1990, 2630, 190, 782, 379], f: [890, 2510, 161], y: [720, 1190, 135], z: [2830, 3080, 242] },
    links: [['in', 'a', 49], ['a', 'b', 70, 0], ['b', 'c', 55], ['b', 'y', 36], ['y', 'f', 38], ['f', 'e', 43], ['f', 'c', 29], ['c', 'e', 60], ['c', 'd', 68], ['d', 'e', 43], ['e', 'z', 48, 0.02]],
    bands: [['b', 0], ['d', 1], ['f', 2]], notes: ['a', 'y'], coffers: [['d', 1], ['y', 2], ['z', 3]],
    stair: 'ticket', holder: 'd', wake: 'protest', dark: 0.73, spare: ['a', 'b', 'c', 'e', 'y', 'z'],
    set(s) {
      // 控えをしまう部屋だけ棺の列から外し、札と帳簿を見比べられるようにする。
      s.set(c('ledgers'), s.at('y', -71, -51), -0.14);
      s.rows('b', 'a', c('queue'), 4, 168, 143);
      // 札の色見本を並べた列の中央に、くじを引く一人分の空きを作る。
      s.rows('c', 'd', remnant('docket'), 3, 163, 112);
      s.action('draw', 'c', '箱から札を一枚引く', c('lotbox'), { unless: 'protest', after: true });
      s.action('protest', 'y', '控えの箱の底を抜き、札をぶちまける', remnant('lots'), {
        unless: 'draw', after: remnant('exposed'), other: true,
      });
      s.light(s.at('y', 14, 23), 127, [0.81, 0.7, 0.61], 46);
      s.set(c('confess'), s.at('z', 97, -120));
      s.light(s.at('c'), 304, [0.72, 0.62, 0.47], 73);
      s.earth('c', G_HOLY);
    },
  },
};
