import { type Plan, remnant, high as h, field as f, relic, type ObjectAt } from './plan';
import { HIGHHOLD } from '../../land/highhold';
import { G_ROCK, G_RUIN, G_WASTE, G_GRAVE, G_BATTLE } from '../site';

const tally = (k: keyof typeof HIGHHOLD): ObjectAt => ['highhold', HIGHHOLD[k]];

export const CRAGS: Record<string, Plan> = {
  gaol: {
    rooms: { in: [720, 710, 165], a: [1320, 710, 162, 472, 314], b: [2230, 700, 162, 838, 295], c: [2870, 1400, 169, 305, 916], d: [2210, 1920, 160, 787, 295], e: [1280, 1740, 174, 385, 383], y: [1290, 2460, 158], z: [2890, 2810, 253, 630, 451] },
    links: [['in', 'a', 52, 0], ['a', 'b', 32, 0], ['b', 'c', 44], ['c', 'd', 51, 0.04], ['d', 'e', 28], ['e', 'y', 38], ['c', 'z', 41, 0]],
    bands: [['b', 3], ['e', 2], ['y', 1]], seal: 'c', notes: ['a', 'e'], coffers: [['d', 1], ['y', 2], ['z', 3]], dark: 0.86,
    spare: ['b', 'c', 'd', 'z'],
    set(s) {
      s.rows('b', 'a', h('pitprops'), 4, 162, 103);
      s.set(remnant('keys'), s.across('c', 'z', 49, -85), s.b.dir('c', 'z'));
      s.set(remnant('keys'), s.at('a', -71, -93));
      s.rows('c', 'z', ['barricade', 0], 7, 106, 122);
      s.rows('d', 'e', h('pitprops'), 5, 157, 124);
      s.earth('z', G_ROCK);
      s.well(s.at('z'), 284); s.light(s.at('c', -104, 51), 196, [0.74, 0.56, 0.27], 48);
      s.well(s.across('c', 'z', 264, -28), 121);
      s.action('brace', s.across('c', 'z', 275), '割れた支柱を引き倒す', h('shoring'), { after: h('fallen'), r: 42, dir: s.b.dir('c', 'z') + Math.PI / 2 });
      s.wake('d', 'brace', 0); s.wake('z', 'breach', 1);
      for (const k of [-1, 1]) s.set(h('pitframe'), s.at('z', k * 143, 56));
    },
  },
  windgraves: {
    rooms: { in: [2050, 3540, 214], a: [2160, 2950, 171], b: [1330, 2760, 149], c: [2040, 1950, 251, 1350, 447, 0.4], d: [1110, 1370, 168], e: [2870, 2060, 147], y: [3190, 1530, 120], z: [2430, 880, 241] },
    links: [['in', 'a', 45], ['a', 'b', 72], ['b', 'c', 34], ['b', 'd', 32], ['a', 'c', 58], ['c', 'e', 69], ['e', 'y', 35], ['c', 'z', 64], ['d', 'z', 32]],
    bands: [['b', 3], ['d', 1], ['c', 2, 1], ['e', 0]], notes: ['a', s => s.at('d', 57, 29)], coffers: [['y', 3], [s => s.at('b', 42, 38), 1], ['d', 1], ['z', 2]], spare: ['a', 'b', 'c', 'd', 'z', 'y'],
    set(s) {
      s.set(h('windpoles'), s.at('b', -62, -53), 0.47);
      s.scatter(relic('remains'), s.at('b', -46, -16));
      s.earth('c', G_BATTLE, 381);
      s.rows('c', 'd', h('windpoles'), 4, 143, 153);
      // 帰らない一人の墓だけ、風下の列に石を積んでいない。
      for (const x of [-103, -35, 35, 103]) s.set(h('cairn'), s.at('d', x, -80 + Math.abs(x) * 0.24));
      s.set(h('cairn'), s.at('d', -124, 23), -0.23);
      s.rows('z', 'a', h('windwall'), 3, 109, 144);
      s.b.graves(s.b.stage('a'), 4, 3, 0.21, 0.1);
      s.set(f('shields'), s.at('y', 0, -57)); s.scatter(relic('bouquet'), s.at('d', 36, -40));
      s.mark('lee', s.at('c', 62, -32));
      s.set(remnant('folded'), s.at('c', -52, -48), -0.25);
      s.set(remnant('folded'), s.at('d', -43, 41), 0.25);
      s.set(h('windwall'), s.at('c', 62, -78));
    },
  },
  kilnunder: {
    rooms: { in: [690, 2170, 169], a: [1250, 2180, 184, 423, 274], b: [1760, 1390, 162, 390, 560], c: [2210, 2150, 256, 485, 623], d: [1690, 2990, 158], e: [2730, 2900, 142], y: [2890, 1430, 173], z: [3280, 2150, 240, 491, 386] },
    links: [['in', 'a', 52], ['a', 'b', 43], ['a', 'd', 40], ['b', 'c', 48], ['d', 'c', 43], ['c', 'e', 50], ['b', 'y', 37], ['y', 'z', 41], ['e', 'z', 49], ['a', 'c', 36]],
    bands: [['b', 3], ['c', 0], ['d', 1], ['e', 2]], notes: ['a', s => s.at('y', -42, -5)], coffers: [['b', 1], [s => s.at('y', 55, 4), 2], ['z', 3]], spare: ['a', 'c', 'e', 'y'], dark: 0.89,
    set(s) {
      s.rows('a', 'c', h('lyejars'), 3, 79, 96);
      s.set(remnant('bread'), s.at('c', 118, 43), -0.61);
      s.light(s.at('c', 86, 24), 145);
      s.set(h('bloomery'), s.at('c', 117, 159));
      s.set(h('bellows'), s.at('c', -115, 128));
      s.rows('y', 'b', f('tun'), 2, 106, 86);
      s.light(s.at('c', 114, 116), 303, [1, 0.38, 0.19]); s.well(s.at('e'), 149);
      for (const [i, p] of [s.at('c', -130, -104), s.at('c', 103, -89), s.at('e', -12, 0)].entries()) s.action('pot-' + i, p, '灰汁の壺を割る', h('jar'), { after: h('broken'), r: 37 });
    },
  },
  ashvillage: {
    rooms: { in: [620, 2570, 207], a: [1170, 2600, 198], b: [1850, 3140, 187], c: [1880, 2120, 202], d: [2630, 2440, 204], e: [1860, 1240, 177], y: [1140, 1600, 148], z: [2960, 1430, 242] },
    links: [['in', 'a', 54], ['a', 'b', 51], ['b', 'd', 39], ['a', 'c', 44], ['b', 'c', 62], ['a', 'y', 61], ['c', 'e', 58], ['e', 'y', 32], ['d', 'z', 36], ['e', 'z', 63]],
    bands: [['b', 0], ['d', 1], ['y', 4]], notes: ['a', 'e'], coffers: [['b', 2], ['d', 2], ['e', 1], ['c', 3, 'uncovered']], spare: ['a', 'b', 'c', 'e'],
    set(s) {
      // 家から運び出せた物だけが街道へ向かう荷車の脇に残る。
      s.set(h('ashcart'), s.at('b', -78, -69), -0.78);
      s.scatter(relic('sack'), s.at('b', -14, -52));
      for (const k of ['a', 'c', 'e']) {
        s.set(k === 'c' ? remnant('dolls') : h('ashroof'), s.at(k, -68, -91)); s.set(h('chimney'), s.at(k, 106, -6));
        s.earth(k, G_WASTE);
        s.scatter(relic('ashbed'), s.at(k)); s.scatter(relic('charbeam'), s.at(k, -83, 61));
      }
      s.mark('dolls', s.at('c', -51, -29));
      s.scatter(relic('bouquet'), s.at('c', -51, -29));
      s.wake('c', 'rafters', 2);
    },
  },
  foundry: {
    rooms: { in: [3200, 3090, 158], a: [2720, 2620, 163], b: [1960, 2590, 173, 1280, 299], c: [1910, 1680, 270, 741, 550], d: [1080, 1690, 156, 315, 1100], e: [2710, 1720, 169, 370, 925], y: [1920, 860, 138], z: [3250, 950, 241] },
    links: [['in', 'a', 57], ['a', 'b', 48, 0], ['a', 'e', 41], ['b', 'd', 33], ['b', 'c', 89, 0.01], ['d', 'c', 54, 0], ['c', 'e', 46, 0], ['c', 'y', 29, 0], ['e', 'z', 53], ['y', 'z', 32]],
    bands: [['a', 3], ['d', 1], ['e', 2], ['c', 4]], notes: ['b', 'y'], coffers: [['d', 2], ['y', 1], ['z', 3]],
    spare: ['b', 'c', 'd', 'e', 'y', 'z'], dark: 0.78, holder: 'c',
    set(s) {
      s.set(remnant('clappers'), s.at('c', -81, -62), -0.46);
      s.set(remnant('clappers'), s.at('y', 5, -67));
      s.set(h('pitframe'), s.at('c', 41, -145));
      s.rows('b', 'a', h('bellmould'), 5, 218, 98);
      for (const id of ['d', 'e']) {
        s.rows(id, 'a', h('bellows'), 2, 97, 105);
        s.set(h('bloomery'), s.at(id, 0, -231));
        s.light(s.at(id, -6, -196), 261, [1, 0.45, 0.15]);
      }
      s.well(s.at('c'), 328);
      s.action('tongue', 'y', '磨かれた鐘の舌を取る', h('clapper'), { r: 38 });
      s.light(s.at('y', 11, 16), 133, [1, 0.73, 0.42], 68);
      s.action('cast', 'c', '鐘に舌を掛ける', h('testBell'), { when: 'tongue', before: true, r: 50 });
      s.action('strike', 'c', '鐘を打って矢を返す', h('testBell'), { when: 'cast', again: true, r: 50 });
      s.rows('z', 'e', h('slabpillar'), 3, 123, 141); s.earth('z', G_RUIN);
      for (let i = -4; i <= 4; i++) s.scatter(relic('spear'), s.at('y', i * 20, -51), 0);
    },
  },
  ovenhouse: {
    rooms: { in: [880, 3110, 206], a: [1570, 2740, 217], b: [2100, 2170, 186], c: [1270, 1820, 242], d: [2080, 1220, 191], e: [3030, 1600, 163], z: [3100, 2740, 222] },
    links: [['in', 'a', 57], ['a', 'b', 47], ['a', 'c', 77], ['b', 'd', 54], ['d', 'c', 48], ['d', 'e', 43], ['b', 'e', 51], ['b', 'z', 57], ['e', 'z', 36]],
    bands: [['a', 0], ['b', 2], ['e', 3]], notes: ['c', 'z'], coffers: [['d', 2], ['e', 1], ['z', 2]], holder: 'c', wake: 'smoke',
    spare: ['b', 'c', 'z'],
    set(s) {
      s.set(h('greatoven'), s.at('c', -44, -120));
      s.light(s.at('c', -29, -65), 243, [1, 0.58, 0.24]);
      s.set(remnant('lasts'), s.at('c', 52, -101));
      s.rows('c', 'a', f('sheaves'), 3, 90, 141);
      s.action('bread', s.at('c', -84, -8), 'パンを焼き薬を補う　残り火は一度きり', h('bread'), { unless: 'smoke', after: h('eaten'), other: true, r: 43 });
      s.action('smoke', s.at('c', 60, -27), '配給簿をくべる　残り火は一度きり', h('ration'), { unless: 'bread', after: h('burnt'), other: true, r: 43 });
      s.set(h('ashcart'), s.at('z', -104, 35)); s.set(h('burntgate'), s.at('z', 73, -93));
      s.set(h('minehouse'), s.at('b', 0, -135));
    },
  },
  echomine: {
    rooms: { in: [3430, 2360, 158], a: [2840, 2180, 186], b: [2510, 1340, 164], c: [1880, 2020, 218], d: [1720, 3030, 144], e: [1050, 2740, 133], f: [1950, 820, 146], y: [1110, 1110, 129], z: [720, 1860, 251] },
    links: [['in', 'a', 39], ['a', 'b', 38], ['b', 'f', 41], ['b', 'c', 53], ['a', 'd', 34], ['c', 'd', 32], ['d', 'e', 33], ['e', 'z', 48], ['c', 'z', 31], ['f', 'y', 28], ['y', 'z', 42]],
    bands: [['b', 0], ['d', 1], ['z', 4]], notes: ['a', 'e'], coffers: [['b', 1], ['z', 2], ['f', 3, 'ore']],
    spare: ['a', 'c', 'e', 'y', 'f'], wake: 'fourth', holder: 'a', dark: 0.94,
    set(s) {
      s.action('hail', 'a', '坑道へ呼びかける', h('pitframe'), { again: true, unless: 'fourth', after: true });
      for (const k of ['f', 'e', 'y']) {
        s.set(h('pitprops'), s.at(k, 84, -59));
        s.scatter(relic('spear'), s.at(k, 15, -45));
      }
      s.set(remnant('tally'), s.at('c', -16, -86));
      s.light(s.at('c', -26, -36), 195, [0.65, 0.77, 0.92], 79);
      s.earth('c', G_ROCK); s.well(s.at('a'), 160);
      s.rows('c', 'd', h('oretub'), 3, 118, 127);
    },
  },
  masoncamp: {
    rooms: { in: [3030, 710, 211], a: [2660, 1300, 199], b: [1960, 1090, 162], c: [1850, 1990, 236, 800, 463], d: [980, 1980, 188], e: [1180, 2680, 173], y: [3100, 2360, 162], z: [2170, 2890, 239, 841, 383] },
    links: [['in', 'a', 43], ['a', 'b', 36], ['b', 'd', 41], ['d', 'e', 32], ['a', 'y', 38], ['a', 'c', 58], ['d', 'c', 68], ['y', 'z', 42], ['e', 'z', 61], ['z', 'c', 49]],
    bands: [['d', 0], ['b', 4], ['e', 3], ['y', 2]], notes: ['a', 'z'], coffers: [['b', 1], ['d', 1], ['y', 3]], spare: ['b', 'c', 'z'],
    set(s) {
      s.rows('z', 'd', ['gravestone', 3], 5, 113, 99);
      s.rows('c', 'd', h('quarryblock'), 5, 152, 185);
      s.set(remnant('compass'), s.at('c', 77, -47), 0.37);
      s.earth('c', G_GRAVE);
      s.scatter(tally('SUPPER'), s.at('c', 92, 40));
      s.set(h('statue'), s.at('b', 67, 67));
      s.action('slate', 'c', '日付のない石に名を刻む', h('tomb'), { after: h('waiting'), r: 43 });
    },
  },
};
