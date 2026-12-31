import { type Plan, remnant, marsh as m, relic, city, type Scene } from './plan';
import { G_FOREST, G_GRAVE, G_SWAMP, G_RUIN } from '../site';

function kiln(s: Scene, room: string, side: number) {
  s.set(m('kiln'), s.at(room, 0, 74 * side));
  s.light(s.at(room, 2, 55 * side), 158, [0.93, 0.38, 0.14]);
  for (let i = -3; i <= 3; i++) s.scatter(relic('ashbed'), s.at(room, i * 39, side * (i % 2 ? 75 : 105)));
}

export const FENS: Record<string, Plan> = {
  eelhouse: {
    rooms: { in: [2800, 3370, 206], a: [2680, 2830, 207], b: [1710, 2510, 181], c: [2680, 1840, 179, 305, 1110], d: [1260, 1780, 189], e: [1790, 1120, 165], y: [880, 2430, 124], z: [2680, 850, 259] },
    links: [['in', 'a', 59], ['a', 'b', 40], ['b', 'y', 29], ['a', 'c', 53, 0], ['b', 'd', 40], ['d', 'e', 39], ['e', 'z', 52], ['d', 'c', 38], ['c', 'z', 48, 0]],
    bands: [['b', 0], ['y', 1], ['e', 3]], notes: ['a', 'e'], coffers: [['d', 1], ['y', 2]],
    spare: ['a', 'c', 'd', 'z'],
    set(s) {
      s.set(remnant('eel'), s.at('c', -92, -24), 1.06);
      s.set(remnant('eel'), s.at('c', 98, 21), -1.37);
      s.set(m('eelpots'), s.at('c', -109, 21));
      s.rows('c', 'z', m('nets'), 4, 184, 119);
      s.set(m('stilthouse'), s.at('a', 128, -51));
      // 籠は沼の底から真っ直ぐ引く。水路は両岸に人の通る土手を残す。
      const a = s.at('a'), z = s.at('z'), dir = s.b.dir('z', 'a') - Math.PI / 2;
      s.action('haul', s.at('a', -69, -13), '沼の底から魚かごを揚げる', remnant('capstan'), { after: true });
      s.action('empty', 'a', '魚かごをひっくり返す', m('beached'), { when: 'landed', after: m('drained'), r: 70, dir });
      s.set(m('sunkboat'), s.at('z', 119, 46));
      s.b.chest(s.at('z', -125, 48), 2);
      s.set(m('boathouse'), s.at('d', -76, -92));
      s.earth('c', G_SWAMP);
      s.ford({ x: a.x, y: (a.y + z.y) * 0.5 }, 55, Math.abs(z.y - a.y) * 0.5 - 51, 12, 7);
      for (let y = Math.min(a.y, z.y); y <= Math.max(a.y, z.y); y += 52) s.b.clear.push({ x: a.x, y, r: 54 });
      s.wake('a', 'empty', ['leech*6', 'worm']);
      s.wake('c', 'haul', 2);
    },
  },
  // 杭に沿ってくねる土手、流れを横切る旧道、流れの先の浅瀬。
  sunkway: {
    rooms: { in: [510, 2000, 202], a: [1060, 2000, 167], b: [1480, 1240, 132], c: [1940, 2000, 187, 1420, 271], d: [2300, 900, 157], e: [3090, 1210, 159], y: [1950, 2830, 172], z: [3110, 2000, 251] },
    links: [['in', 'a', 51], ['a', 'b', 42], ['a', 'c', 57, 0], ['c', 'z', 53, 0], ['c', 'y', 69, 0.04], ['b', 'd', 45], ['d', 'e', 62], ['e', 'z', 41]],
    bands: [['b', 3], ['d', 1, 1], ['e', 0], ['y', 2]], notes: ['a', 'y'], coffers: [['e', 1], ['d', 2], ['y', 3]], spare: ['a', 'c', 'y', 'z'],
    set(s) {
      s.set(m('signpost'), s.at('a', 6, -76), s.b.dir('a', 'c'));
      s.set(m('keelup'), s.at('y', 38, 102));
      s.set(m('stiltroot'), s.at('z', -110, -129));
      s.earth('c', G_SWAMP, 684);
      s.ford(s.at('c'), 693, 131, 9, 5);
      s.set(remnant('boots'), s.across('c', 'y', 81, -64), s.b.dir('c', 'y') - Math.PI / 2);
      s.set(remnant('boots'), s.at('y', -75, 19), -1.3);
      for (let i = -8; i <= 8; i++) {
        const p = s.across('c', 'y', (i % 3 === 0 ? -101 : 87), i * 72);
        s.scatter(m('reeds'), p, s.b.dir('c', 'y'));
        if (i % 3 === 0) s.set(m('bogstakes'), p);
      }
      s.light(s.at('y'), 191, [0.43, 0.8, 0.62], 57);
    },
  },
  singinghole: {
    rooms: { in: [1920, 3250, 162], a: [1920, 2680, 173], b: [950, 1870, 159], c: [1930, 1850, 302], d: [2850, 1830, 139], y: [3280, 2430, 118], z: [1920, 830, 252] },
    links: [['in', 'a', 43], ['a', 'b', 30], ['a', 'c', 72], ['a', 'd', 33], ['b', 'c', 35], ['d', 'c', 42], ['d', 'y', 28], ['c', 'z', 37, 0]],
    bands: [['b', 0], ['d', 2]], notes: ['a', 'z'], coffers: [['b', 1], ['y', 2], ['z', 3]], dark: 0.88, seal: 'c', spare: ['a', 'c', 'z'],
    set(s) {
      for (let i = 0; i < 8; i++) {
        const p = s.b.off('c', (i + 0.5) * Math.PI / 4, 232);
        s.set(i % 2 ? m('holestone') : city('psalm'), p, i * Math.PI / 4);
        s.scatter(relic('candles'), p);
      }
      s.set(remnant('mouths'), s.at('c', -16, -134));
      s.light(s.at('c', -18, -85), 154, [0.44, 0.8, 0.71], 58);
      s.well(s.at('c'), 321); s.set(m('rootpillar'), s.at('a', -92, -11));
      s.action('pitch', 'c', '石の響きを聴く', m('holestone'), { again: true, unless: 'open', after: true });
      s.wake(s.at('c', -166, 55), 'bass', 1);
      s.wake(s.at('c', 154, -46), 'breath', 3);
      s.wake(s.at('c', 63, 136), 'end', 4);
      s.rows('z', 'c', m('boatcoffin'), 3, 134, 135); s.light(s.at('z', 0, 56), 244, [0.64, 0.83, 0.57], 66);
    },
  },
  charcoaltown: {
    rooms: { in: [2710, 630, 203], a: [2200, 1020, 184], b: [1250, 1220, 172], c: [2360, 2020, 230], d: [1560, 2680, 171], e: [3050, 2470, 198], z: [2430, 3010, 227] },
    links: [['in', 'a', 43], ['a', 'b', 57], ['a', 'c', 39], ['b', 'd', 38], ['c', 'e', 45], ['c', 'd', 58], ['d', 'z', 54], ['z', 'e', 47]],
    bands: [['b', 2], ['d', 4]], notes: ['c', 'a'], coffers: [['b', 2], ['d', 1], ['z', 2], ['c', 3, 'kennel']],
    holder: 'e', wake: 'moon', spare: ['c', 'd', 'z'],
    set(s) {
      kiln(s, 'c', -1); kiln(s, 'd', 1); kiln(s, 'z', -1);
      s.set(remnant('kennel'), s.at('c', -82, -18), 0.78);
      s.set(remnant('kennel'), s.at('d', 75, 40), -0.16);
      s.action('kennel', s.at('c', 24, -20), '残り火を掻き出す', relic('ashbed'));
      s.set(m('peat'), s.at('c', 83, -76), -0.55);
      s.light(s.at('c', 22, -24), 110, [1, 0.32, 0.12], 3);
      s.wake('c', 'smell', 0);
      s.rows('z', 'c', m('mushlog'), 3, 82, 140);
      s.earth('d', G_RUIN); s.earth('z', G_FOREST);
    },
  },
  saltpans: {
    rooms: { in: [640, 2880, 162], a: [1390, 2880, 176, 624, 302], b: [1390, 1800, 186, 322, 1110], c: [2180, 1820, 205, 610, 440], d: [2880, 1890, 200, 339, 1350], y: [2080, 860, 166], z: [2900, 2930, 244, 515, 425] },
    links: [['in', 'a', 49, 0.03], ['a', 'b', 40], ['b', 'c', 74, 0], ['c', 'd', 44], ['b', 'y', 30], ['y', 'd', 54], ['d', 'z', 55, 0], ['c', 'z', 40, 0.1]],
    bands: [['b', 0], ['d', 2], ['c', 3], ['y', 4]], notes: ['a', 'c'], coffers: [['y', 3], ['d', 2], ['b', 1]], dark: 0.66, spare: ['c', 'b', 'd', 'z'],
    set(s) {
      for (const k of ['b', 'c', 'd']) {
        const to = k === 'b' ? 'a' : k === 'c' ? 'd' : 'z';
        s.rows(k, to, m('brine'), 3, 126, 122);
        s.light(s.at(k), 237, [1, 0.78, 0.45]);
        s.earth(k, G_GRAVE);
        s.scatter(relic('blackwater'), s.at(k, 0, 23));
        for (let i = -1; i < 2; i++) s.mark(k + i, s.across(k, to, 125 * i));
      }
      s.set(remnant('salt'), s.across('c', 'd', -67, 99), s.b.dir('c', 'd'));
      s.set(m('sluice'), s.at('a', -100, 53)); s.well(s.at('y'));
      s.rows('z', 'a', m('saltcasks'), 3, 107, 129);
      s.action('brine', 'c', 'レバーを下げて塩水を抜く', m('valve'), { after: m('sluiced'), r: 42 });
    },
  },
  watchpost: {
    rooms: { in: [3550, 800, 206], a: [2960, 1160, 202], b: [2220, 960, 196], c: [2590, 1960, 215], d: [3000, 2710, 166], e: [1750, 2260, 182], y: [1780, 3030, 144], z: [820, 1680, 238] },
    links: [['in', 'a', 43], ['a', 'c', 71], ['a', 'b', 34], ['b', 'z', 40], ['c', 'd', 33], ['c', 'e', 62], ['d', 'y', 32], ['y', 'e', 28], ['e', 'z', 42], ['b', 'e', 46]],
    bands: [['b', 2], ['d', 0], ['c', 4], ['e', 3], ['y', 1]], notes: ['a', 'd'], coffers: [['c', 1], ['z', 2], ['y', 3]],
    spare: ['a', 'c', 'e'],
    set(s) {
      for (const k of ['a', 'e']) s.b.brazier(s.at(k).x, s.at(k).y - 91, 219);
      s.action('last', 'c', '三つ目の狼煙を上げる', remnant('coldClay'), { after: ['brazier', 0] });
      s.set(remnant('alarm'), s.at('c', -19, -106));
      s.scatter(relic('charbeam'), s.at('c', 32, -76));
      s.set(m('lamppole'), s.at('c', -116, -73));
      s.rows('c', 'b', m('bogstakes'), 3, 102, 133);
      s.set(m('stilthouse2'), s.at('e', -88, -133));
      s.set(m('ragtree'), s.at('a', 42, 93));
    },
  },
  candlehouse: {
    rooms: { in: [980, 3000, 162], a: [980, 2390, 184, 373, 464], b: [1700, 2370, 159, 399, 304], c: [2400, 2370, 181, 546, 362], d: [3130, 2350, 183, 310, 671], y: [1150, 1430, 149, 337, 396], z: [2310, 1370, 237, 1050, 405] },
    links: [['in', 'a', 41, 0], ['a', 'b', 46, 0.01], ['b', 'c', 41, 0], ['c', 'd', 34], ['b', 'y', 46], ['d', 'z', 51], ['y', 'z', 47, 0.02]],
    bands: [['b', 2], ['c', 0], ['d', 1]], notes: ['a', 'y'], coffers: [['c', 1], ['d', 2], ['z', 3, 'melt']], dark: 0.97,
    spare: ['a', 'c', 'z', 'y'],
    set(s) {
      s.action('taper', 'a', '長い蝋燭に火を移す', m('waxstump'), { again: true, unless: 'melt', after: true });
      s.action('mould', 'z', '蝋で固めた鎖を火にかざす', m('waxChain'), { again: true, unless: 'melt', after: m('melted'), r: 46 });
      s.light(s.at('a', 1, 3), 80, [1, 0.64, 0.32], 26);
      s.well(s.at('z', -8, 34), 137);
      s.rows('z', 'y', m('waxstump'), 8, 114, 140);
      s.set(remnant('taper'), s.at('c', 72, -83));
      s.light(s.at('c', 71, -50), 149);
      s.set(remnant('taper'), s.at('a', -104, -62), -0.19);
      s.rows('c', 'b', city('votives'), 3, 129, 141);
      s.set(m('lamppole'), s.at('a', 93, -61)); s.light(s.at('a', 93, -61), 141);
      s.set(m('saltpan'), s.at('y', -71, -39));
      s.mark('drip', s.at('c', 77, -32));
      s.scatter(relic('candles'), s.at('c', 77, -32));
    },
  },
  snarewood: {
    rooms: { in: [2210, 460, 207], a: [2260, 1030, 199], b: [1550, 1440, 135], c: [1640, 2100, 170], d: [2460, 2330, 150], e: [3100, 1810, 182], y: [860, 1820, 131], z: [2200, 3150, 243] },
    links: [['in', 'a', 58], ['a', 'b', 31], ['a', 'e', 54], ['b', 'c', 38], ['b', 'y', 35], ['e', 'd', 36], ['c', 'd', 45], ['d', 'z', 41], ['y', 'z', 31, 0.08]],
    bands: [['c', 1], ['d', 4], ['e', 0]], notes: ['a', 'y'], coffers: [['e', 1], ['y', 2], ['z', 2]],
    spare: ['a', 'c', 'd'],
    set(s) {
      const laps: [string, string][] = [['a', 'e'], ['a', 'b'], ['b', 'c'], ['d', 'e'], ['c', 'd'], ['d', 'z']];
      for (let i = 0; i < laps.length; i++) {
        const [a, d] = laps[i];
        const p = s.between(a, d, 0.47);
        s.action('snare' + i, p, '細いワイヤーを切る', m('wire'), {
          r: 57, dir: s.b.dir(a, d), unless: 'sprung' + i, after: m('cutSnare'), other: m('sprung'),
        });
        s.mark('wire' + i, p);
        s.scatter(relic('crow'), { x: p.x + 16, y: p.y + 9 });
      }
      s.set(remnant('pelts'), s.at('c', -42, -83), -0.4);
      s.set(m('snare'), s.at('c', 50, -74));
      s.scatter(relic('crow'), s.at('c', -22, -47));
      s.set(m('ragtree'), s.at('d', 88, -38)); s.set(m('nets'), s.at('a', -76, 69));
    },
  },
};
